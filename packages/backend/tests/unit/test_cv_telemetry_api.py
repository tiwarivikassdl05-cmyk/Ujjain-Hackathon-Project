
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
    from unittest.mock import patch
    from app.services.safety import SafetyState
    from app.services.safety_loop import sync_alerts
    dev_id = get_unique_dev_id(db_session)
    now = [100.0]
    safety = SafetyState(clock=lambda: now[0])

    def eval_and_sync(vis, objs):
        safety.update_cv("HEALTHY", vis, objs)
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
            sync_alerts(db_session, state, reasons)
        return state

    eval_and_sync("CLEAR", [])
    now[0] += 3.0
    assert eval_and_sync("CLEAR", []) == "SAFE"
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 0

    assert eval_and_sync("REDUCED", []) == "CAUTION"
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE", severity="WARNING", type="CAUTION").count() == 1

    assert eval_and_sync("REDUCED", []) == "CAUTION"
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 1

    assert eval_and_sync("CLEAR", [{"class": "person", "proximity": "CLOSE"}]) == "DANGER"
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE", severity="CRITICAL", type="DANGER").count() == 1

    eval_and_sync("CLEAR", [])
    now[0] += 3.0
    assert eval_and_sync("CLEAR", []) == "SAFE"
    assert db_session.query(Alert).filter(Alert.device_id==dev_id, Alert.status=="ACTIVE", Alert.alert_id.like("ALT_CV_%")).count() == 0

def test_cv_alert_isolation(client: TestClient, auth_headers: dict, db_session: Session):
    import time
    from unittest.mock import patch
    from app.services.safety import SafetyState
    from app.services.safety_loop import sync_alerts
    dev_id = get_unique_dev_id(db_session)
    now = [100.0]
    safety = SafetyState(clock=lambda: now[0])

    # Create an active legacy alert manually
    legacy_alert = Alert(
        alert_id=f"ALT_LEGACY_{int(time.time()*1000)}",
        device_id=dev_id,
        severity="CRITICAL",
        type="EMERGENCY_STOP",
        message="Legacy trigger",
        status="ACTIVE",
        created_at=time.time()
    )
    db_session.add(legacy_alert)
    db_session.commit()

    def eval_and_sync(vis):
        safety.update_cv("HEALTHY", vis, [])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
            sync_alerts(db_session, state, reasons)
        return state

    # B. active legacy alert + SAFE CV → legacy alert remains ACTIVE
    eval_and_sync("CLEAR")
    now[0] += 3.0
    assert eval_and_sync("CLEAR") == "SAFE"
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 1

    # C. active CV + active legacy + SAFE CV → only CV alert resolves
    assert eval_and_sync("REDUCED") == "CAUTION"
    assert db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").count() == 2

    eval_and_sync("CLEAR")
    now[0] += 3.0
    assert eval_and_sync("CLEAR") == "SAFE"
    # CV alert is resolved, legacy alert remains active
    active_alerts = db_session.query(Alert).filter_by(device_id=dev_id, status="ACTIVE").all()
    assert len(active_alerts) == 1
    assert active_alerts[0].alert_id.startswith("ALT_LEGACY_")
