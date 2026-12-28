import pytest
import time
from sqlalchemy.orm import Session
from app.models.device import Device
from app.models.telemetry import TelemetryReading
from app.models.alert import Alert
from app.schemas.telemetry import TelemetryReadingSchema
from app.services.telemetry import ingest_telemetry_payload
from packages.simulator.scenarios.scenarios import get_scenario_payload

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_pipeline_normal_to_rupture(db_session: Session):
    device_id = "DEMO_PIPE_01"
    db_session.add(Device(device_id=device_id, name="Demo Device", registered_at=time.time()))
    db_session.commit()
    
    # 1. NORMAL
    payload_dict = get_scenario_payload(device_id, "NORMAL")
    payload = TelemetryReadingSchema(**payload_dict)
    ingest_telemetry_payload(db_session, payload)
    db_session.commit()
    
    dev = db_session.query(Device).filter_by(device_id=device_id).first()
    assert dev.health_score > 90.0, "NORMAL health should be high"
    assert dev.state == "RUNNING", "Relay state should be RUNNING"
    
    alerts_normal = db_session.query(Alert).filter_by(device_id=device_id).all()
    assert len(alerts_normal) == 0, "No alerts should exist in NORMAL state"
    
    normal_health = dev.health_score
    
    # 2. JOINT DEGRADING
    payload_dict = get_scenario_payload(device_id, "JOINT_DEGRADING")
    payload = TelemetryReadingSchema(**payload_dict)
    ingest_telemetry_payload(db_session, payload)
    db_session.commit()
    
    dev = db_session.query(Device).filter_by(device_id=device_id).first()
    assert dev.health_score < normal_health, "Health score must degrade"
    
    alerts_degrading = db_session.query(Alert).filter_by(device_id=device_id).all()
    assert len(alerts_degrading) == 1, "Exactly one alert should be created for WARNING"
    assert alerts_degrading[0].severity == "WARNING", "Escalation should hit WARNING"
    
    # Send another JOINT_DEGRADING to verify deduplication
    payload_dict = get_scenario_payload(device_id, "JOINT_DEGRADING")
    payload = TelemetryReadingSchema(**payload_dict)
    ingest_telemetry_payload(db_session, payload)
    db_session.commit()
    
    alerts_degrading_dup = db_session.query(Alert).filter_by(device_id=device_id).all()
    assert len(alerts_degrading_dup) == 1, "Duplicate warnings must not be created"
    
    # 3. JOINT RUPTURE
    payload_dict = get_scenario_payload(device_id, "JOINT_RUPTURE")
    assert payload_dict["relay_state"] == "OPEN", "Hardware relay must report OPEN on rupture"
    assert payload_dict["local_alert"]["active"] is True, "Local safety must trigger"
    
    payload = TelemetryReadingSchema(**payload_dict)
    ingest_telemetry_payload(db_session, payload)
    db_session.commit()
    
    dev = db_session.query(Device).filter_by(device_id=device_id).first()
    assert dev.state == "SHUTDOWN", "Device state must reflect SHUTDOWN hardware status"
    assert dev.health_score < 50.0, "Health score must be critically low"
    
    alerts_rupture = db_session.query(Alert).filter_by(device_id=device_id).all()
    assert len(alerts_rupture) == 2, "Escalation must create a new CRITICAL alert alongside WARNING"
    
    critical_alerts = [a for a in alerts_rupture if a.severity == "CRITICAL"]
    assert len(critical_alerts) == 1, "One CRITICAL alert must exist"
    assert critical_alerts[0].type == "EMERGENCY_STOP", "Type must accurately reflect E-Stop"
    assert critical_alerts[0].device_id == device_id, "Device ID must remain perfectly consistent"
    assert "features" in critical_alerts[0].sensor_snapshot, "Snapshot must be populated" # Verify snapshot format or existence
