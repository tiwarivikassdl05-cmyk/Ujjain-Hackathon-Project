"""MineGuard camera node: detect people and vehicles, publish twice a second."""
import argparse
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import cv2
import paho.mqtt.client as mqtt
from dotenv import load_dotenv
from ultralytics import YOLO

from packages.cv_pipeline.cv_engine import estimate_visibility, evaluate_risk, get_proximity

load_dotenv()
VEHICLE_ID = os.getenv("VEHICLE_ID", "device001")
COCO = {"person": "person", "car": "vehicle", "truck": "vehicle", "bus": "vehicle", "motorcycle": "vehicle"}
latest_jpeg = None


class Stream(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/video_feed":
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=FRAME")
        self.end_headers()
        try:
            while True:
                if latest_jpeg:
                    self.wfile.write(b"--FRAME\r\nContent-Type: image/jpeg\r\n\r\n" + latest_jpeg + b"\r\n")
                time.sleep(0.1)
        except (BrokenPipeError, ConnectionResetError):
            pass


def enhance(frame):
    """Contrast boost (CLAHE). Can help in light haze; cannot see through dense fog."""
    lab = cv2.cvtColor(frame, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    l = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(l)
    return cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)


def detect(model, frame):
    objects = []
    for box in model(frame, conf=0.4, verbose=False)[0].boxes:
        name = COCO.get(model.names[int(box.cls)])
        if not name:
            continue
        x1, y1, x2, y2 = (max(0, int(v)) for v in box.xyxy[0].tolist())
        objects.append({"class": name, "confidence": round(float(box.conf), 3),
                        "bbox": [x1, y1, x2, y2],
                        "proximity": get_proximity([x1, y1, x2, y2], frame.shape[0])})
    return objects


def main():
    global latest_jpeg
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default="0")
    args = ap.parse_args()
    source = int(args.source) if args.source.isdigit() else args.source

    model = YOLO("yolov8n.pt")   # downloads once; run once while online

    client = mqtt.Client(client_id=f"camera_{VEHICLE_ID}")
    if os.getenv("CAMERA_MQTT_USERNAME"):
        client.username_pw_set(os.getenv("CAMERA_MQTT_USERNAME"), os.getenv("CAMERA_MQTT_PASSWORD"))
    client.connect_async(os.getenv("MQTT_HOST", "localhost"), int(os.getenv("MQTT_PORT", "1883")))
    client.loop_start()

    server = ThreadingHTTPServer((os.getenv("STREAM_HOST", "127.0.0.1"), 8001), Stream)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    cap = cv2.VideoCapture(source)
    last_sent, last_key = 0.0, None
    while True:
        ok, frame = cap.read()
        if not ok and isinstance(source, str):     # loop a recorded demo video
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ok, frame = cap.read()

        vision, status, risk, reasons, error = None, "OFFLINE", "CAUTION", ["PIPELINE_ERROR"], None
        if ok:
            try:
                score, visibility = estimate_visibility(frame)   # measured on the raw frame
                objects = detect(model, enhance(frame))
                vision = {"visibility_score": round(score, 3), "visibility_state": visibility, "objects": objects}
                risk, reasons = evaluate_risk(score, visibility, objects)
                status = "LIVE"
                for o in objects:
                    cv2.rectangle(frame, tuple(o["bbox"][:2]), tuple(o["bbox"][2:]), (0, 0, 255), 2)
                latest_jpeg = cv2.imencode(".jpg", frame)[1].tobytes()
            except Exception as e:
                status, error = "DEGRADED", str(e)
        else:
            latest_jpeg, error = None, "Camera frame unavailable"
            cap.release()
            time.sleep(0.5)
            cap = cv2.VideoCapture(source)

        now = time.time()
        key = (status, risk)
        if key != last_key or now - last_sent >= 0.5:   # changes go out immediately
            payload = {"schema_version": "2.0", "device_id": VEHICLE_ID,
                       "timestamp_ms": int(now * 1000), "sequence_no": int(now * 1000),
                       "pipeline_status": status, "vision": vision,
                       "risk_state": risk, "reason_codes": reasons}
            if error:
                payload["error_detail"] = error
            client.publish(f"mineguard/{VEHICLE_ID}/cv-telemetry", json.dumps(payload), qos=1)
            last_sent, last_key = now, key


if __name__ == "__main__":
    main()
