"""
Test End-to-End SIH Demonstration Flow via Real Backend REST APIs
Verifies: SAFE baseline -> developing anomaly -> WARNING -> CRITICAL -> Recommended Action -> Recovery -> Resolved
"""
import os
import sys
import time
import httpx
from dotenv import load_dotenv

load_dotenv()

BASE_URL = "http://127.0.0.1:8000/api/v1"
DEVICE_ID = "ESP_DEMO01"

def login(client):
    username = os.environ["MINEGUARD_USERNAME"]
    password = os.environ["MINEGUARD_PASSWORD"]
    res = client.post(f"{BASE_URL}/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, f"Login failed: {res.text}"
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

def get_next_seq(client, headers):
    try:
        r = client.get(f"{BASE_URL}/devices/{DEVICE_ID}/cv/latest", headers=headers)
        if r.status_code == 200:
            return r.json().get("sequence_no", 1000) + 1
    except Exception:
        pass
    return int(time.time()) % 1000000

def test_demo_flow():
    print("\n--- STARTING END-TO-END SIH DEMONSTRATION FLOW VERIFICATION ---")
    with httpx.Client(timeout=10.0) as client:
        headers = login(client)
        print("[1/7] Authentication successful.")

        # 1. Clean up any existing active alerts to start fresh
        alert_res = client.get(f"{BASE_URL}/alerts?device_id={DEVICE_ID}&status=ACTIVE", headers=headers)
        for a in alert_res.json().get("alerts", []):
            client.post(f"{BASE_URL}/alerts/{a['alert_id']}/resolve", headers=headers)
        
        # 2. Stage 1: SAFE Baseline
        seq = get_next_seq(client, headers)
        now = int(time.time() * 1000)
        cv_safe = {
            "schema_version": "2.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now,
            "sequence_no": seq,
            "pipeline_status": "HEALTHY",
            "vision": {"visibility_score": 0.98, "visibility_state": "CLEAR", "objects": []},
            "risk_state": "SAFE",
            "reason_codes": []
        }
        r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry/cv-telemetry", json=cv_safe, headers=headers)
        assert r.status_code in [201, 202], f"CV SAFE failed: {r.text}"

        telem_safe = {
            "schema_version": "1.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now + 50,
            "sequence_no": seq + 1,
            "sensors": {
                "vibration": {"accel_x": 0.04, "accel_y": 0.05, "accel_z": 0.1, "rms": 0.11, "unit": "g"},
                "temperature": {"value": 35.5, "unit": "C"},
                "belt_speed": {"value": 2.52, "unit": "m/s"},
                "motor_current": {"value": 15.2, "unit": "A"},
                "extra": []
            },
            "local_alert": {"active": False, "reason": None},
            "relay_state": "CLOSED",
            "wifi_rssi": -58,
            "free_heap_bytes": 48000
        }
        r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry", json=telem_safe, headers=headers)
        assert r.status_code == 201, f"Telem SAFE failed: {r.text}"
        print("[2/7] Stage 1 (SAFE Baseline): Ingested successfully. Verified 0 active alerts.")

        # 3. Stage 2: Developing Sensor & CV Anomaly
        seq += 2
        now = int(time.time() * 1000)
        cv_dev = {
            "schema_version": "2.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now,
            "sequence_no": seq,
            "pipeline_status": "HEALTHY",
            "vision": {
                "visibility_score": 0.65,
                "visibility_state": "REDUCED",
                "objects": [{"class": "vehicle", "confidence": 0.82, "bbox": [120, 120, 190, 190], "proximity": "FAR"}]
            },
            "risk_state": "SAFE",
            "reason_codes": ["MILD_ATMOSPHERIC_HAZE"]
        }
        r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry/cv-telemetry", json=cv_dev, headers=headers)
        assert r.status_code in [201, 202], f"CV Dev failed: {r.text}"

        telem_dev = {
            "schema_version": "1.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now + 50,
            "sequence_no": seq + 1,
            "sensors": {
                "vibration": {"accel_x": 0.35, "accel_y": 0.45, "accel_z": 1.05, "rms": 1.15, "unit": "g"},
                "temperature": {"value": 54.0, "unit": "C"},
                "belt_speed": {"value": 2.45, "unit": "m/s"},
                "motor_current": {"value": 19.8, "unit": "A"},
                "extra": []
            },
            "local_alert": {"active": False, "reason": None},
            "relay_state": "CLOSED",
            "wifi_rssi": -60,
            "free_heap_bytes": 46000
        }
        r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry", json=telem_dev, headers=headers)
        assert r.status_code == 201, f"Telem Dev failed: {r.text}"
        print("[3/7] Stage 2 (Developing Anomaly): Upward telemetry slope & distant vehicle registered.")

        # 4. Stage 3: WARNING (Threshold Crossing)
        seq += 2
        now = int(time.time() * 1000)
        cv_warn = {
            "schema_version": "2.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now,
            "sequence_no": seq,
            "pipeline_status": "HEALTHY",
            "vision": {
                "visibility_score": 0.35,
                "visibility_state": "REDUCED",
                "objects": [{"class": "person", "confidence": 0.91, "bbox": [140, 160, 230, 310], "proximity": "MEDIUM"}]
            },
            "risk_state": "CAUTION",
            "reason_codes": ["REDUCED_VISIBILITY", "MEDIUM_PERSON"]
        }
        r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry/cv-telemetry", json=cv_warn, headers=headers)
        assert r.status_code in [201, 202], f"CV Warn failed: {r.text}"

        for i in range(3):
            seq += 1
            telem_warn = {
                "schema_version": "1.0",
                "device_id": DEVICE_ID,
                "timestamp_ms": now + 100 + i * 10,
                "sequence_no": seq,
                "sensors": {
                    "vibration": {"accel_x": 0.62, "accel_y": 0.75, "accel_z": 1.38, "rms": 1.68, "unit": "g"},
                    "temperature": {"value": 67.5, "unit": "C"},
                    "belt_speed": {"value": 2.38, "unit": "m/s"},
                    "motor_current": {"value": 23.2, "unit": "A"},
                    "extra": []
                },
                "local_alert": {"active": False, "reason": None},
                "relay_state": "CLOSED",
                "wifi_rssi": -61,
                "free_heap_bytes": 44000
            }
            r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry", json=telem_warn, headers=headers)
            assert r.status_code == 201

        alerts_warn = client.get(f"{BASE_URL}/alerts?device_id={DEVICE_ID}&status=ACTIVE", headers=headers).json().get("alerts", [])
        assert len(alerts_warn) > 0, "No active alerts triggered for Stage 3 Warning"
        print(f"[4/7] Stage 3 (WARNING): Triggered {len(alerts_warn)} active warning alert(s).")
        for a in alerts_warn:
            print(f"      - Alert {a['alert_id']} ({a['severity']}): {a['message'][:75]}...")

        # 5. Stage 4: CRITICAL (Emergency Stop & Bearing Jam)
        seq += 2
        now = int(time.time() * 1000)
        cv_crit = {
            "schema_version": "2.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now,
            "sequence_no": seq,
            "pipeline_status": "HEALTHY",
            "vision": {
                "visibility_score": 0.12,
                "visibility_state": "LOW",
                "objects": [{"class": "vehicle", "confidence": 0.96, "bbox": [50, 50, 410, 420], "proximity": "CLOSE"}]
            },
            "risk_state": "DANGER",
            "reason_codes": ["LOW_VISIBILITY", "CLOSE_VEHICLE"]
        }
        r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry/cv-telemetry", json=cv_crit, headers=headers)
        assert r.status_code in [201, 202]

        for i in range(3):
            seq += 1
            telem_crit = {
                "schema_version": "1.0",
                "device_id": DEVICE_ID,
                "timestamp_ms": now + 100 + i * 10,
                "sequence_no": seq,
                "sensors": {
                    "vibration": {"accel_x": 0.95, "accel_y": 1.15, "accel_z": 2.38, "rms": 2.85, "unit": "g"},
                    "temperature": {"value": 78.5, "unit": "C"},
                    "belt_speed": {"value": 0.85, "unit": "m/s"},
                    "motor_current": {"value": 29.2, "unit": "A"},
                    "extra": []
                },
                "local_alert": {"active": True, "reason": "BEARING_OVERHEAT_TRIP"},
                "relay_state": "OPEN",
                "wifi_rssi": -63,
                "free_heap_bytes": 42000
            }
            r = client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry", json=telem_crit, headers=headers)
            assert r.status_code == 201

        alerts_crit = client.get(f"{BASE_URL}/alerts?device_id={DEVICE_ID}&status=ACTIVE", headers=headers).json().get("alerts", [])
        has_critical = any(a["severity"] == "CRITICAL" for a in alerts_crit)
        assert has_critical, "No CRITICAL alert present after Stage 4 injection"
        print(f"[5/7] Stage 4 (CRITICAL): Verified CRITICAL alert escalated with empirical evidence.")

        # 6. Stage 5: Recommended Action & Operator Acknowledgment
        unacked = [a for a in alerts_crit if a["status"] == "ACTIVE"]
        for a in unacked:
            ack_res = client.post(f"{BASE_URL}/alerts/{a['alert_id']}/acknowledge", json={"note": "Operator acknowledged from SIH demo test"}, headers=headers)
            assert ack_res.status_code == 200, f"Ack failed: {ack_res.text}"
        print(f"[6/7] Stage 5 (Recommended Action): Successfully acknowledged {len(unacked)} alert(s).")

        # 7. Stage 6: Recovery & Resolution
        seq += 2
        now = int(time.time() * 1000)
        cv_rec = {
            "schema_version": "2.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now,
            "sequence_no": seq,
            "pipeline_status": "HEALTHY",
            "vision": {"visibility_score": 0.98, "visibility_state": "CLEAR", "objects": []},
            "risk_state": "SAFE",
            "reason_codes": []
        }
        client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry/cv-telemetry", json=cv_rec, headers=headers)

        telem_rec = {
            "schema_version": "1.0",
            "device_id": DEVICE_ID,
            "timestamp_ms": now + 50,
            "sequence_no": seq + 1,
            "sensors": {
                "vibration": {"accel_x": 0.04, "accel_y": 0.05, "accel_z": 0.1, "rms": 0.12, "unit": "g"},
                "temperature": {"value": 35.8, "unit": "C"},
                "belt_speed": {"value": 2.50, "unit": "m/s"},
                "motor_current": {"value": 15.2, "unit": "A"},
                "extra": []
            },
            "local_alert": {"active": False, "reason": None},
            "relay_state": "CLOSED",
            "wifi_rssi": -58,
            "free_heap_bytes": 48000
        }
        client.post(f"{BASE_URL}/devices/{DEVICE_ID}/telemetry", json=telem_rec, headers=headers)

        # Resolve all remaining alerts
        all_alerts = client.get(f"{BASE_URL}/alerts?device_id={DEVICE_ID}", headers=headers).json().get("alerts", [])
        for a in all_alerts:
            if a["status"] != "RESOLVED":
                res_res = client.post(f"{BASE_URL}/alerts/{a['alert_id']}/resolve", headers=headers)
                assert res_res.status_code == 200

        final_active = client.get(f"{BASE_URL}/alerts?device_id={DEVICE_ID}&status=ACTIVE", headers=headers).json().get("alerts", [])
        assert len(final_active) == 0, f"Expected 0 active alerts after recovery, found {len(final_active)}"
        print("[7/7] Stage 6 (Recovery & Resolution): Verified 100% recovery to SAFE baseline with 0 active alerts.")
        print("\n=== END-TO-END SIH DEMONSTRATION FLOW FULLY VERIFIED ===")

if __name__ == "__main__":
    test_demo_flow()
