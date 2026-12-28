import pytest
import time
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.models.device import Device
from app.models.telemetry import CVTelemetryReading
from app.models.alert import Alert

# Helper functions (reuse from existing tests)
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

def test_unknown_device_returns_404(client: TestClient, auth_headers: dict, db_session: Session):
    """POST CV telemetry for a device that does not exist should return 404."""
    unknown_id = "unknown_device_123"
    payload = {
        "schema_version": "2.0",
        "device_id": unknown_id,
        "timestamp_ms": 1000000,
        "sequence_no": get_unique_seq(),
        "pipeline_status": "HEALTHY",
        "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": []},
        "risk_state": "SAFE",
        "reason_codes": []
    }
    resp = client.post(f"/api/v1/devices/{unknown_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)
    assert resp.status_code == 404
    assert "Device not found" in resp.json()["detail"]

def test_failure_safety_no_db_entry(client: TestClient, auth_headers: dict, db_session: Session):
    """OFFLINE pipeline emitting SAFE must be rejected and not create DB row."""
    dev_id = get_unique_dev_id(db_session)
    seq = get_unique_seq()
    count_before = db_session.query(CVTelemetryReading).count()
    payload = {
        "schema_version": "2.0",
        "device_id": dev_id,
        "timestamp_ms": 1000000,
        "sequence_no": seq,
        "pipeline_status": "OFFLINE",
        "vision": None,
        "risk_state": "SAFE",
        "reason_codes": []
    }
    resp = client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)
    assert resp.status_code == 400
    assert "must not emit SAFE" in resp.json()["detail"]
    # Ensure no DB row was created
    assert db_session.query(CVTelemetryReading).count() == count_before
