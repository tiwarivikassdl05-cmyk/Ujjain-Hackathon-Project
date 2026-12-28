# Integration test for deterministic CV telemetry lifecycle (SAFE → CAUTION → DANGER → SAFE) and alert resolution

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app.models.device import Device
from app.models.alert import Alert
from app.services.safety import SafetyState
from app.services.safety_loop import sync_alerts
from unittest.mock import patch


def get_unique_seq():
    if not hasattr(get_unique_seq, "counter"):
        get_unique_seq.counter = 200000
    get_unique_seq.counter += 1
    return get_unique_seq.counter


def create_device(db_session: Session) -> str:
    dev_id = f"DEMO_{get_unique_seq()}"
    d = Device(device_id=dev_id, name="Demo Device", registered_at=0.0)
    db_session.add(d)
    db_session.commit()
    return dev_id


def post_telemetry(client: TestClient, dev_id: str, seq: int, risk: str, auth_headers: dict):
    payload = {
        "schema_version": "2.0",
        "device_id": dev_id,
        "timestamp_ms": 1000000,
        "sequence_no": seq,
        "pipeline_status": "HEALTHY",
        "vision": {
            "visibility_score": 1.0,
            "visibility_state": "CLEAR",
            "objects": []
        },
        "risk_state": risk,
        "reason_codes": [risk]
    }
    return client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=payload, headers=auth_headers)


def test_cv_alert_lifecycle(client: TestClient, auth_headers: dict, db_session: Session):
    # Setup device
    dev_id = create_device(db_session)
    now = [100.0]
    safety = SafetyState(clock=lambda: now[0])

    with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
        # 1. SAFE – no active CV alert after CLEAR_HOLD_S with both sensors fresh
        seq1 = get_unique_seq()
        resp = post_telemetry(client, dev_id, seq1, "SAFE", auth_headers)
        assert resp.status_code == 202
        safety.update_cv("HEALTHY", "CLEAR", [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        now[0] += 3.0
        safety.update_cv("HEALTHY", "CLEAR", [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "SAFE"
        sync_alerts(db_session, state, reasons)
        assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 0

        # 2. CAUTION – creates WARNING alert
        seq2 = get_unique_seq()
        resp = post_telemetry(client, dev_id, seq2, "CAUTION", auth_headers)
        assert resp.status_code == 202
        safety.update_cv("HEALTHY", "REDUCED", [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "CAUTION"
        sync_alerts(db_session, state, reasons)
        warning_alert = db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE", severity="WARNING", type="CAUTION").one_or_none()
        assert warning_alert is not None

        # 3. DANGER – creates CRITICAL alert (warning may remain unless resolved on SAFE)
        seq3 = get_unique_seq()
        resp = post_telemetry(client, dev_id, seq3, "DANGER", auth_headers)
        assert resp.status_code == 202
        safety.update_cv("HEALTHY", "CLEAR", [{"class": "person", "proximity": "CLOSE"}])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "DANGER"
        sync_alerts(db_session, state, reasons)
        critical_alert = db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE", severity="CRITICAL", type="DANGER").one_or_none()
        assert critical_alert is not None

        # 4. SAFE – resolves any active CV alerts after hold window
        seq4 = get_unique_seq()
        resp = post_telemetry(client, dev_id, seq4, "SAFE", auth_headers)
        assert resp.status_code == 202
        safety.update_cv("HEALTHY", "CLEAR", [])
        safety.update_range(200, True)
        safety.evaluate()
        now[0] += 3.0
        safety.update_cv("HEALTHY", "CLEAR", [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "SAFE"
        sync_alerts(db_session, state, reasons)
        assert db_session.query(Alert).filter(Alert.device_id == dev_id, Alert.status == "ACTIVE", Alert.alert_id.like("ALT_CV_%")).count() == 0

