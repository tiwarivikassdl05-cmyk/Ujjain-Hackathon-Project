import time
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app.models.device import Device
from app.models.alert import Alert
from app.services.safety import SafetyState
from app.services.safety_loop import sync_alerts
from unittest.mock import patch

def get_unique_seq():
    if not hasattr(get_unique_seq, 'counter'):
        get_unique_seq.counter = 200000
    get_unique_seq.counter += 1
    return get_unique_seq.counter

def get_unique_dev_id(db_session: Session):
    dev_id = f"TEST_DEV_{get_unique_seq()}"
    d = Device(device_id=dev_id, name="Test", registered_at=time.time())
    db_session.add(d)
    db_session.commit()
    return dev_id

def send_risk(client: TestClient, auth_headers: dict, dev_id: str, risk_state: str, seq=None):
    if seq is None:
        seq = get_unique_seq()
    payload = {
        "schema_version": "2.0",
        "device_id": dev_id,
        "timestamp_ms": 1000,
        "sequence_no": seq,
        "pipeline_status": "HEALTHY",
        "vision": {"visibility_score": 1.0, "visibility_state": "CLEAR", "objects": []},
        "risk_state": risk_state,
        "reason_codes": [risk_state]
    }
    return client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)

# A. Legacy ACTIVE alert + CV SAFE: CV alerts resolve, legacy remains ACTIVE
def test_legacy_active_cv_safe_isolation(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    legacy = Alert(
        alert_id=f"ALT_LEGACY_{int(time.time()*1000)}",
        device_id=dev_id,
        severity="WARNING",
        type="EMERGENCY_STOP",
        message="Legacy",
        status="ACTIVE",
        created_at=time.time()
    )
    db_session.add(legacy)
    db_session.commit()
    resp = send_risk(client, auth_headers, dev_id, "SAFE")
    assert resp.status_code == 202
    active = db_session.query(Alert).filter(Alert.device_id == dev_id, Alert.status == "ACTIVE").all()
    assert len(active) == 1
    assert active[0].alert_id.startswith("ALT_LEGACY_")

# B. Legacy CRITICAL + CV CAUTION: CV WARNING is created, legacy stays
def test_legacy_critical_cv_caution_isolation(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    legacy = Alert(
        alert_id=f"ALT_LEGACY_{int(time.time()*1000)}",
        device_id=dev_id,
        severity="CRITICAL",
        type="EMERGENCY_STOP",
        message="Legacy",
        status="ACTIVE",
        created_at=time.time()
    )
    db_session.add(legacy)
    db_session.commit()
    resp = send_risk(client, auth_headers, dev_id, "CAUTION")
    assert resp.status_code == 202
    safety = SafetyState()
    with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
        safety.update_cv("HEALTHY", "REDUCED", [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "CAUTION"
        sync_alerts(db_session, state, reasons)
    active = db_session.query(Alert).filter(Alert.device_id == dev_id, Alert.status == "ACTIVE").all()
    assert len(active) == 2
    cv_alerts = [a for a in active if a.alert_id.startswith("ALT_CV_")]
    assert len(cv_alerts) == 1
    assert cv_alerts[0].severity == "WARNING"
    assert cv_alerts[0].type == "CAUTION"

# C. Legacy WARNING + CV DANGER: CV CRITICAL is created, legacy stays
def test_legacy_warning_cv_danger_isolation(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    legacy = Alert(
        alert_id=f"ALT_LEGACY_{int(time.time()*1000)}",
        device_id=dev_id,
        severity="WARNING",
        type="EMERGENCY_STOP",
        message="Legacy",
        status="ACTIVE",
        created_at=time.time()
    )
    db_session.add(legacy)
    db_session.commit()
    resp = send_risk(client, auth_headers, dev_id, "DANGER")
    assert resp.status_code == 202
    safety = SafetyState()
    with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
        safety.update_cv("HEALTHY", "CLEAR", [{"class": "person", "proximity": "CLOSE"}])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "DANGER"
        sync_alerts(db_session, state, reasons)
    active = db_session.query(Alert).filter(Alert.device_id == dev_id, Alert.status == "ACTIVE").all()
    assert len(active) == 2
    cv_alerts = [a for a in active if a.alert_id.startswith("ALT_CV_")]
    assert len(cv_alerts) == 1
    assert cv_alerts[0].severity == "CRITICAL"
    assert cv_alerts[0].type == "DANGER"

# D. Repeated CV CAUTION should not duplicate CV WARNING
def test_repeated_cv_caution_no_duplicate(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    resp1 = send_risk(client, auth_headers, dev_id, "CAUTION")
    assert resp1.status_code == 202
    resp2 = send_risk(client, auth_headers, dev_id, "CAUTION")
    assert resp2.status_code == 202
    safety = SafetyState()
    with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
        safety.update_cv("HEALTHY", "REDUCED", [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        sync_alerts(db_session, state, reasons)
        state, reasons = safety.evaluate()
        sync_alerts(db_session, state, reasons)
    active_cv = db_session.query(Alert).filter(
        Alert.device_id == dev_id,
        Alert.status == "ACTIVE",
        Alert.alert_id.like("ALT_CV_%")
    ).all()
    assert len(active_cv) == 1
    assert active_cv[0].severity == "WARNING"

# E. Existing CV DANGER behavior creates CRITICAL alert when CV WARNING already exists
def test_cv_danger_when_warning_exists(client: TestClient, auth_headers: dict, db_session: Session):
    dev_id = get_unique_dev_id(db_session)
    resp1 = send_risk(client, auth_headers, dev_id, "CAUTION")
    assert resp1.status_code == 202
    resp2 = send_risk(client, auth_headers, dev_id, "DANGER")
    assert resp2.status_code == 202
    safety = SafetyState()
    with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
        safety.update_cv("HEALTHY", "REDUCED", [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        sync_alerts(db_session, state, reasons)

        safety.update_cv("HEALTHY", "CLEAR", [{"class": "person", "proximity": "CLOSE"}])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "DANGER"
        sync_alerts(db_session, state, reasons)
    active = db_session.query(Alert).filter(Alert.device_id == dev_id, Alert.status == "ACTIVE").all()
    assert len(active) == 1
    assert active[0].severity == "CRITICAL"
    assert active[0].type == "DANGER"
    warning = db_session.query(Alert).filter(Alert.device_id == dev_id, Alert.status == "ACTIVE", Alert.severity == "WARNING").first()
    assert warning is None
    resolved_warnings = db_session.query(Alert).filter(Alert.device_id == dev_id, Alert.status == "RESOLVED", Alert.severity == "WARNING").all()
    assert len(resolved_warnings) == 1
    assert resolved_warnings[0].resolved_at is not None

# F. Existing alerts_api tests remain passing (implicitly verified by full test suite)

