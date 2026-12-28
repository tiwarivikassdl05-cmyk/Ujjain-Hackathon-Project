import re

# I will rewrite the entire test_cv_telemetry_api.py from scratch to be perfect.
# It only has a few tests.

code = """
import pytest
import time
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.models.device import Device
from app.models.telemetry import CVTelemetryReading
from app.models.alert import Alert

def get_unique_seq():
    if not hasattr(get_unique_seq, 'counter'):
        get_unique_seq.counter = 100000
    get_unique_seq.counter += 1
    return get_unique_seq.counter

def get_unique_dev_id(db_session: Session):
    dev_id = f"TEST_DEV_{get_unique_seq()}"
    d = Device(device_id=dev_id, name="Test", registered_at=time.time())
    db_session.add(d)
    db_session.commit()
    return dev_id

def test_ingest_cv_telemetry_healthy_persists(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    seq = get_unique_seq()
    payload = {
        "schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 1000000, "sequence_no": seq,
        "pipeline_status": "HEALTHY", "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": [{"class": "vehicle", "confidence": 0.95, "bbox": [10, 10, 50, 50], "proximity": "FAR"}]},
        "risk_state": "SAFE", "reason_codes": []
    }
    response = client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)
    assert response.status_code == 202
    persisted_id = response.json()["persisted_id"]
    reading = db_session.query(CVTelemetryReading).filter(CVTelemetryReading.id == persisted_id).first()
    assert reading is not None
    assert reading.device_id == dev_id
    assert reading.sequence_no == seq

def test_sequence_ordering(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    seq1 = get_unique_seq()
    seq2 = get_unique_seq()
    
    def send(seq):
        payload = {"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 1000000, "sequence_no": seq, "pipeline_status": "HEALTHY", "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": []}, "risk_state": "SAFE", "reason_codes": []}
        return client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)
        
    assert send(seq1).status_code == 202
    assert send(seq2).status_code == 202
    assert send(seq1).status_code == 409
    assert send(seq2).status_code == 409

def test_failure_safety_rules(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    def send(status, risk):
        seq = get_unique_seq()
        payload = {"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 1000000, "sequence_no": seq, "pipeline_status": status, "vision": None, "risk_state": risk, "reason_codes": []}
        return client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)

    assert send("OFFLINE", "SAFE").status_code == 400
    assert send("DEGRADED", "SAFE").status_code == 400
    assert send("OFFLINE", "CAUTION").status_code == 202
    assert send("DEGRADED", "CAUTION").status_code == 202

def test_invalid_payload_no_db_row(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    count_before = db_session.query(CVTelemetryReading).count()
    payload = {"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": -500, "sequence_no": get_unique_seq(), "pipeline_status": "HEALTHY", "risk_state": "SAFE", "reason_codes": []}
    assert client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers).status_code == 422
    assert db_session.query(CVTelemetryReading).count() == count_before

def test_auth_required(client: TestClient, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    payload = {"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 1000000, "sequence_no": get_unique_seq(), "pipeline_status": "HEALTHY", "risk_state": "SAFE", "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": []}}
    assert client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload).status_code == 401

def test_risk_scenarios(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    def send_risk(vis_score, vis_state, risk):
        payload = {"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 1000000, "sequence_no": get_unique_seq(), "pipeline_status": "HEALTHY", "vision": {"visibility_score": vis_score, "visibility_state": vis_state, "objects": []}, "risk_state": risk, "reason_codes": [risk]}
        return client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)

    assert send_risk(1.0, "CLEAR", "SAFE").status_code == 202
    assert send_risk(0.5, "REDUCED", "CAUTION").status_code == 202
    assert send_risk(0.1, "LOW", "DANGER").status_code == 202

def test_db_unique_constraint(db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    seq = get_unique_seq()
    db_session.add(CVTelemetryReading(device_id=dev_id, timestamp_ms=1000, ingested_at=0.0, sequence_no=seq, schema_version="2.0", pipeline_status="HEALTHY", risk_state="SAFE"))
    db_session.commit()
    
    db_session.add(CVTelemetryReading(device_id=dev_id, timestamp_ms=2000, ingested_at=0.0, sequence_no=seq, schema_version="2.0", pipeline_status="HEALTHY", risk_state="SAFE"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

def test_get_latest_cv_telemetry(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    assert client.get(f"/api/v1/devices/{dev_id}/cv/latest", headers=auth_headers).status_code == 404
    
    seq1 = get_unique_seq()
    client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json={"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 1000, "sequence_no": seq1, "pipeline_status": "HEALTHY", "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": []}, "risk_state": "SAFE", "reason_codes": []}, headers=auth_headers)
    
    seq2 = get_unique_seq()
    client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json={"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 2000, "sequence_no": seq2, "pipeline_status": "HEALTHY", "vision": {"visibility_score": 0.5, "visibility_state": "REDUCED", "objects": [{"class":"vehicle", "confidence":0.9, "bbox":[0,0,10,10], "proximity":"CLOSE"}]}, "risk_state": "DANGER", "reason_codes": ["CLOSE_VEHICLE"]}, headers=auth_headers)
    
    resp2 = client.get(f"/api/v1/devices/{dev_id}/cv/latest", headers=auth_headers)
    assert resp2.status_code == 200
    data = resp2.json()
    assert data["sequence_no"] == seq2
    assert data["risk_state"] == "DANGER"
    assert data["visibility_state"] == "REDUCED"
    assert len(data["objects"]) == 1

def test_cv_alerts_generation(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    def send_risk(risk):
        payload = {"schema_version": "2.0", "device_id": dev_id, "timestamp_ms": 1000, "sequence_no": get_unique_seq(), "pipeline_status": "HEALTHY", "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": []}, "risk_state": risk, "reason_codes": [risk]}
        client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)

    send_risk("SAFE")
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 0
    send_risk("CAUTION")
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE", severity="WARNING").count() == 1
    send_risk("CAUTION")
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 1
    send_risk("DANGER")
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE", severity="CRITICAL").count() == 1
    send_risk("SAFE")
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 0
"""

with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "w") as f:
    f.write(code)
