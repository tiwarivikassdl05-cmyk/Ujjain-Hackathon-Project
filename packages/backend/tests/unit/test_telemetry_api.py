def test_ingest_telemetry_and_history(client, auth_headers):
    # Register device first
    client.post("/api/v1/devices", json={"device_id": "TELE_D1", "name": "T Device", "location": "Loc"}, headers=auth_headers)
    
    payload = {
        "schema_version": "1.0",
        "device_id": "TELE_D1",
        "timestamp_ms": 10000000,
        "sequence_no": 1,
        "sensors": {
            "vibration": {"accel_x": 0.1, "accel_y": 0.2, "accel_z": 9.8, "rms": 0.15, "unit": "g"},
            "temperature": {"value": 40.5, "unit": "C"},
            "belt_speed": {"value": 1.2, "unit": "m/s"},
            "motor_current": {"value": 15.0, "unit": "A"},
            "extra": []
        },
        "local_alert": {"active": False, "reason": None},
        "relay_state": "CLOSED",
        "wifi_rssi": -60,
        "free_heap_bytes": 20000
    }
    
    res = client.post("/api/v1/devices/TELE_D1/telemetry", json=payload, headers=auth_headers)
    assert res.status_code == 201
    
    # Get history
    res2 = client.get("/api/v1/devices/TELE_D1/telemetry", headers=auth_headers)
    assert res2.status_code == 200
    data = res2.json()
    assert data["count"] == 1
    assert data["data"][0]["vibration_rms"] == 0.15

def test_ingest_telemetry_invalid_device(client, auth_headers):
    payload = {
        "schema_version": "1.0",
        "device_id": "MISSING_D",
        "timestamp_ms": 10000000,
        "sequence_no": 1,
        "sensors": {
            "vibration": {"accel_x": 0, "accel_y": 0, "accel_z": 0, "rms": 0},
            "temperature": {"value": 0},
            "belt_speed": {"value": 0},
            "motor_current": {"value": 0}
        },
        "local_alert": {"active": False},
        "relay_state": "CLOSED",
        "wifi_rssi": -60,
        "free_heap_bytes": 20000
    }
    res = client.post("/api/v1/devices/MISSING_D/telemetry", json=payload, headers=auth_headers)
    assert res.status_code == 404

def test_ingest_telemetry_malformed(client, auth_headers):
    client.post("/api/v1/devices", json={"device_id": "TELE_D2", "name": "T2"}, headers=auth_headers)
    # Missing required sensors
    payload = {
        "device_id": "TELE_D2",
        "timestamp_ms": 10000000,
        "sensors": {}
    }
    res = client.post("/api/v1/devices/TELE_D2/telemetry", json=payload, headers=auth_headers)
    assert res.status_code == 422
