import cv2
import numpy as np
import time
import json
import os
import argparse
from dotenv import load_dotenv
import paho.mqtt.client as mqtt
import logging
import httpx
from packages.cv_pipeline.cv_engine import estimate_visibility, get_proximity, evaluate_risk, CLASSES, CLASS_MAP

import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from socketserver import ThreadingMixIn

load_dotenv()

# Global for MJPEG streaming
latest_frame = None

class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    pass

class MJPEGHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        global latest_frame
        if self.path == '/video_feed':
            self.send_response(200)
            self.send_header('Age', 0)
            self.send_header('Cache-Control', 'no-cache, private')
            self.send_header('Pragma', 'no-cache')
            self.send_header('Content-Type', 'multipart/x-mixed-replace; boundary=FRAME')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            try:
                while True:
                    frame = latest_frame
                    if frame is not None:
                        ret, jpeg = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
                        if ret:
                            self.wfile.write(b'--FRAME\r\n')
                            self.send_header('Content-Type', 'image/jpeg')
                            self.send_header('Content-Length', len(jpeg))
                            self.end_headers()
                            self.wfile.write(jpeg.tobytes())
                            self.wfile.write(b'\r\n')
                    time.sleep(0.05)
            except Exception as e:
                pass
        else:
            self.send_error(404)
            self.end_headers()

def start_mjpeg_server():
    server = ThreadedHTTPServer(('0.0.0.0', 8001), MJPEGHandler)
    server.serve_forever()
# Configure module‑level logger (INFO level, timestamps)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)
logger = logging.getLogger(__name__)

def _fetch_latest_sequence(device_id: str) -> int:
    """Return the last persisted CV sequence for *device_id*.
    On any error (missing env vars, auth failure, 404, malformed response, network error)
    the function logs a warning and returns ``0`` so the pipeline can continue.
    """
    backend_url = os.getenv("MINEGUARD_BACKEND_URL", "http://127.0.0.1:8000").rstrip("/")
    username = os.getenv("MINEGUARD_USERNAME")
    password = os.getenv("MINEGUARD_PASSWORD")
    if not username or not password:
        logger.warning("Missing MINEGUARD_USERNAME or MINEGUARD_PASSWORD; starting sequence at 0")
        return 0
    try:
        with httpx.Client(timeout=5.0) as client:
            login_resp = client.post(
                f"{backend_url}/api/v1/auth/login",
                json={"username": username, "password": password},
            )
            if login_resp.status_code != 200:
                logger.warning(f"Auth failed (status {login_resp.status_code}); starting sequence at 0")
                return 0
            token = login_resp.json().get("access_token")
            if not token:
                logger.warning("Login response missing access_token; starting sequence at 0")
                return 0
            headers = {"Authorization": f"Bearer {token}"}
            latest_resp = client.get(
                f"{backend_url}/api/v1/devices/{device_id}/cv/latest",
                headers=headers,
            )
            if latest_resp.status_code == 200:
                data = latest_resp.json()
                seq = data.get("sequence_no")
                if isinstance(seq, int):
                    return seq
                logger.warning("Malformed latest telemetry response (no integer sequence_no); starting at 0")
                return 0
            if latest_resp.status_code == 404:
                logger.info("No prior CV telemetry found for device; starting sequence at 0")
                return 0
            logger.warning(f"Failed to fetch latest telemetry (status {latest_resp.status_code}); starting at 0")
            return 0
    except Exception as e:
        logger.warning(f"Exception while fetching latest sequence: {e}")
        return 0

def create_telemetry_payload(device_id, sequence_no, status, risk_state, vision_data, error_detail=None, reason_codes=None):
    payload = {
        "schema_version": "2.0",
        "device_id": device_id,
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": sequence_no,
        "pipeline_status": status,
        "vision": vision_data,
        "risk_state": risk_state,
        "reason_codes": reason_codes or []
    }
    if error_detail:
        payload["error_detail"] = error_detail
    return payload

def run_cv_analysis(frame, net, w, h):
    vis_score, vis_state = estimate_visibility(frame)
    objects = []
    
    if net is not None:
        blob = cv2.dnn.blobFromImage(cv2.resize(frame, (300, 300)), 0.007843, (300, 300), (127.5, 127.5, 127.5), False)
        net.setInput(blob)
        detections = net.forward()

        for i in np.arange(0, detections.shape[2]):
            confidence = detections[0, 0, i, 2]
            if confidence > 0.4:
                idx = int(detections[0, 0, i, 1])
                class_name = CLASSES[idx]
                if class_name in CLASS_MAP:
                    mapped_class = CLASS_MAP[class_name]
                    box = detections[0, 0, i, 3:7] * np.array([w, h, w, h])
                    (startX, startY, endX, endY) = box.astype("int")
                    startX, startY = max(0, startX), max(0, startY)
                    endX, endY = min(w, endX), min(h, endY)

                    proximity = get_proximity([startX, startY, endX, endY], h)

                    objects.append({
                        "class": mapped_class,
                        "confidence": float(confidence),
                        "bbox": [int(startX), int(startY), int(endX), int(endY)],
                        "proximity": proximity
                    })
    return vis_score, vis_state, objects

def get_demo_analysis(sequence_no):
    # Cycle through SAFE -> CAUTION -> DANGER deterministically based on sequence_no
    # Period = 30 frames (10 SAFE, 10 CAUTION, 10 DANGER)
    phase = (sequence_no // 10) % 3
    if phase == 0:
        return 0.9, "CLEAR", []
    elif phase == 1:
        return 0.9, "CLEAR", [{
            "class": "vehicle",
            "confidence": 0.85,
            "bbox": [10, 10, 50, 50],
            "proximity": "MEDIUM"
        }]
    else:
        return 0.9, "CLEAR", [{
            "class": "vehicle",
            "confidence": 0.95,
            "bbox": [10, 10, 100, 100],
            "proximity": "CLOSE"
        }]

def publish_mqtt(client, topic, payload):
    if client:
        try:
            client.publish(topic, json.dumps(payload), qos=1)
        except Exception as e:
            print(f"MQTT publish failed: {e}")

def main():
    parser = argparse.ArgumentParser(description="MineGuard AI CV Pipeline")
    parser.add_argument("--source", type=str, default="0", help="Camera index (0) or video file path")
    parser.add_argument("--no-gui", action="store_true", help="Disable visual debug window")
    parser.add_argument("--device", type=str, default="CAM_MINE_01", help="Device ID")
    parser.add_argument("--benchmark-frames", type=int, default=100, help="Frames to run for rolling benchmark. 0 for infinite.")
    parser.add_argument("--mqtt", action="store_true", help="Publish telemetry to MQTT broker")
    parser.add_argument("--host", default=os.getenv("MQTT_HOST", "localhost"), help="MQTT broker host")
    parser.add_argument("--port", type=int, default=int(os.getenv("MQTT_PORT", "1883")), help="MQTT broker port")
    parser.add_argument("--demo", action="store_true", help="Force synthetic demo inputs instead of real CV analysis")
    args = parser.parse_args()

    model_dir = os.path.join(os.path.dirname(__file__), "models")
    prototxt = os.path.join(model_dir, "MobileNetSSD_deploy.prototxt")
    model = os.path.join(model_dir, "MobileNetSSD_deploy.caffemodel")

    # Initialise sequence number from backend (fallback to 0)
    sequence_no = _fetch_latest_sequence(args.device)
    client = None
    topic = f"mineguard/{args.device}/cv-telemetry"

    if args.mqtt:
        client = mqtt.Client(client_id=f"cv_pipeline_{args.device}")
        try:
            client.connect(args.host, args.port, keepalive=60)
            client.loop_start()
        except Exception as e:
            print(f"Could not connect to MQTT broker ({e}). Disabling MQTT publish.")
            client = None

    net = None
    use_demo = args.demo

    if not use_demo:
        if not os.path.exists(prototxt) or not os.path.exists(model):
            print("Model weights not found. Object detection disabled, visibility only.")
        else:
            try:
                net = cv2.dnn.readNet(model, prototxt)
            except Exception as e:
                print(f"Model load failed: {e}. Object detection disabled, visibility only.")

    cap = None
    if not use_demo:
        import sys
        src = int(args.source) if args.source.isdigit() else args.source
        if sys.platform.startswith('win') and isinstance(src, int):
            cap = cv2.VideoCapture(src, cv2.CAP_DSHOW)
        else:
            cap = cv2.VideoCapture(src)
        if not cap.isOpened():
            err_payload = create_telemetry_payload(args.device, sequence_no, "OFFLINE", "CAUTION", None, f"Could not open source {args.source}", ["PIPELINE_ERROR"])
            print(json.dumps(err_payload))
            publish_mqtt(client, topic, err_payload)
            if client:
                client.loop_stop()
                client.disconnect()
            return 1

    print("Starting MineGuard AI CV Pipeline...")
    if use_demo:
        print("Running in SYNTHETIC DEMO mode.")
        
    threading.Thread(target=start_mjpeg_server, daemon=True).start()
    print("MJPEG stream available at http://0.0.0.0:8001/video_feed")

    benchmark_start_time = time.time()
    frames_processed = 0

    while frames_processed < args.benchmark_frames if args.benchmark_frames > 0 else True:
        sequence_no += 1
        frames_processed += 1
        start_time = time.time()
        global latest_frame

        frame = None
        vis_score = 1.0
        vis_state = "CLEAR"
        objects = []
        status = "SIMULATED" if use_demo else "LIVE"
        error_msg = None

        try:
            if use_demo:
                vis_score, vis_state, objects = get_demo_analysis(sequence_no)
                status = "SIMULATED" if use_demo else "LIVE"
                frame = np.zeros((300, 400, 3), dtype=np.uint8)
                h, w = 300, 400
            else:
                ret, frame = cap.read()
                if not ret:
                    if isinstance(src, str):
                        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                        ret, frame = cap.read()
                        if not ret:
                            raise ValueError("Video file frame unavailable after loop")
                    else:
                        raise ValueError("Camera frame unavailable")

                (h, w) = frame.shape[:2]
                vis_score, vis_state, objects = run_cv_analysis(frame, net, w, h)

            latest_frame = frame.copy() if frame is not None else None
            risk_state, reason_codes = evaluate_risk(vis_score, vis_state, objects)

        except Exception as e:
            if "unavailable" in str(e):
                status = "OFFLINE"
            else:
                status = "DEGRADED"
            risk_state = "CAUTION"  # Fail-safe state
            reason_codes = ["PIPELINE_ERROR"]
            error_msg = f"CV analysis failed: {str(e)}"
            vis_score, vis_state, objects = 0.0, "UNKNOWN", []

        vision_data = None
        if status in ("LIVE", "SIMULATED", "HEALTHY"):
            vision_data = {
                "visibility_score": round(vis_score, 3),
                "visibility_state": vis_state,
                "objects": objects
            }

        payload = create_telemetry_payload(args.device, sequence_no, status, risk_state, vision_data, error_msg, reason_codes)

        if frames_processed % 10 == 0 or status in ("OFFLINE", "DEGRADED"):
            print(json.dumps(payload, indent=2))
            publish_mqtt(client, topic, payload)

        end_to_end = time.time() - start_time

        if not args.no_gui and frame is not None:
            display_frame = frame.copy()
            fps_current = 1.0 / end_to_end if end_to_end > 0 else 0
            cv2.putText(display_frame, f"Risk: {risk_state}", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 1,
                        (0, 0, 255) if risk_state == "DANGER" else ((0, 255, 255) if risk_state == "CAUTION" else (0, 255, 0)), 2)
            cv2.putText(display_frame, f"Mode: {status}", (10, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
            cv2.putText(display_frame, f"FPS: {fps_current:.1f}", (10, h - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1)

            for obj in objects:
                color = (0, 0, 255) if obj["proximity"] == "CLOSE" else ((0, 255, 255) if obj["proximity"] == "MEDIUM" else (0, 255, 0))
                startX, startY, endX, endY = obj["bbox"]
                cv2.rectangle(display_frame, (startX, startY), (endX, endY), color, 2)
                label = f"{obj['class']} [{obj['proximity']}]"
                y = startY - 15 if startY - 15 > 15 else startY + 15
                cv2.putText(display_frame, label, (startX, y), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)

            cv2.imshow("MineGuard AI CV Pipeline", display_frame)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

    if cap:
        cap.release()
    if not args.no_gui:
        cv2.destroyAllWindows()
    if client:
        client.loop_stop()
        client.disconnect()

    total_time = time.time() - benchmark_start_time
    avg_fps = frames_processed / total_time if total_time > 0 else 0

    print(f"\nProcessed frames: {frames_processed}")
    print(f"Average FPS: {avg_fps:.1f}")

if __name__ == "__main__":
    main()
