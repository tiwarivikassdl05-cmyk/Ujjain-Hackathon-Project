with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "r") as f:
    content = f.read()
    
# Change the specific lines for get_latest test
new_test = """def test_get_latest_cv_telemetry(client: TestClient, auth_headers: dict, db_session: Session):
    d = Device(device_id="LATEST_DEV", name="L", registered_at=10)
    db_session.add(d)
    db_session.commit()
    
    resp = client.get(f"/api/v1/devices/LATEST_DEV/cv/latest", headers=auth_headers)
    assert resp.status_code == 404
    
    payload1 = {
        "schema_version": "2.0", "device_id": "LATEST_DEV", "timestamp_ms": 1000, "sequence_no": 1,
        "pipeline_status": "HEALTHY", "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": []},
        "risk_state": "SAFE", "reason_codes": []
    }
    client.post(f"/api/v1/devices/LATEST_DEV/telemetry/cv-telemetry", json=payload1, headers=auth_headers)
    
    payload2 = {
        "schema_version": "2.0", "device_id": "LATEST_DEV", "timestamp_ms": 2000, "sequence_no": 2,
        "pipeline_status": "HEALTHY", "vision": {"visibility_score": 0.5, "visibility_state": "REDUCED", "objects": [{"class":"vehicle", "confidence":0.9, "bbox":[0,0,10,10], "proximity":"CLOSE"}]},
        "risk_state": "DANGER", "reason_codes": ["CLOSE_VEHICLE"]
    }
    client.post(f"/api/v1/devices/LATEST_DEV/telemetry/cv-telemetry", json=payload2, headers=auth_headers)
    
    resp2 = client.get(f"/api/v1/devices/LATEST_DEV/cv/latest", headers=auth_headers)
    assert resp2.status_code == 200
    data = resp2.json()
    assert data["sequence_no"] == 2
"""

import re
content = re.sub(r'def test_get_latest_cv_telemetry.*?(?=def test_cv_alerts_generation)', new_test, content, flags=re.DOTALL)
with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "w") as f:
    f.write(content)
