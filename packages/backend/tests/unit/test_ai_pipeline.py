import pytest
import time
import math
from packages.ai_service.pipeline.feature_extractor import extract_features
from packages.ai_service.pipeline.tier2_anomaly import score_anomaly
from packages.ai_service.pipeline.tier3_risk_scorer import compute_health_score, _safe_normalize
from app.services.risk_engine import evaluate_device_risk
from app.models.device import Device
from app.models.telemetry import TelemetryReading
from app.models.alert import Alert
from packages.simulator.scenarios.scenarios import get_scenario_payload
from packages.simulator.main import SCENARIOS

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_feature_extraction():
    window = [
        {"vib_rms": 0.1, "temperature_c": 35.0, "belt_speed_ms": 2.5, "motor_current_a": 15.0},
        {"vib_rms": 0.2, "temperature_c": 36.0, "belt_speed_ms": 2.4, "motor_current_a": 16.0}
    ]
    f = extract_features(window)
    assert f["vibration_rms"] == 0.2
    assert f["temperature_c"] == 36.0
    assert f["belt_speed_ms"] == 2.4
    assert f["motor_current_a"] == 16.0
    assert f["vibration_trend"] > 0
    assert f["temperature_trend"] > 0
    assert f["speed_deviation"] < 0
    assert f["current_spike"] > 0

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_missing_invalid_telemetry_features():
    f = extract_features([])
    assert f == {}
    
    window = [{"vib_rms": 0.1}, {"vib_rms": 0.2}]
    f = extract_features(window)
    assert f["vibration_rms"] == 0.2
    assert f["temperature_c"] == 0.0

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_normalization():
    assert _safe_normalize(1.0, 0.0, 2.0) == 0.5
    assert _safe_normalize(3.0, 0.0, 2.0) == 1.0
    assert _safe_normalize(-1.0, 0.0, 2.0) == 0.0
    assert _safe_normalize(math.nan, 0.0, 2.0) == 0.0
    assert _safe_normalize(math.inf, 0.0, 2.0) == 0.0
    assert _safe_normalize(1.0, 2.0, 2.0) == 0.0

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_anomaly_scoring():
    normal_f = {"vibration_rms": 0.1, "temperature_c": 35.0, "belt_speed_ms": 2.5, "motor_current_a": 15.0}
    score_normal = score_anomaly(normal_f)
    assert 0.0 <= score_normal < 0.2
    
    anom_f = {"vibration_rms": 5.0, "temperature_c": 80.0, "belt_speed_ms": 0.0, "motor_current_a": 50.0}
    score_anom = score_anomaly(anom_f)
    assert score_anom > 0.5

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_deterministic_risk_weighting():
    f = {"vibration_rms": 2.5, "temperature_c": 75.0, "belt_speed_ms": 0.0, "motor_current_a": 28.0, "vibration_trend": 0.5}
    anom_score = 1.0
    res = compute_health_score(f, anom_score)
    assert res["total_risk"] == 1.0
    assert res["health_score"] == 0.0
    assert res["risk_level"] == "CRITICAL"

def _map_payload_to_dict(payload):
    return {
        "vib_rms": payload["sensors"]["vibration"]["rms"],
        "temperature_c": payload["sensors"]["temperature"]["value"],
        "belt_speed_ms": payload["sensors"]["belt_speed"]["value"],
        "motor_current_a": payload["sensors"]["motor_current"]["value"],
        "local_alert": 1 if payload["local_alert"]["active"] else 0,
        "relay_state": payload["relay_state"]
    }

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_each_simulator_scenario():
    for scenario in SCENARIOS:
        payload = get_scenario_payload("TEST_DEV", scenario)
        d = _map_payload_to_dict(payload)
        f = extract_features([d, d])
        anom = score_anomaly(f)
        risk = compute_health_score(f, anom)
        
        # Add safety mechanism logic that exists in evaluate_device_risk
        hardware_stopped = (d["relay_state"] == "OPEN" or d["local_alert"] == 1)
        if hardware_stopped:
            risk["risk_level"] = "EMERGENCY_STOP"
            
        if scenario == "NORMAL":
            assert risk["risk_level"] == "NORMAL" or risk["risk_level"] == "EARLY_ANOMALY"
        elif scenario == "JOINT_RUPTURE":
            assert risk["risk_level"] == "EMERGENCY_STOP"

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_alert_creation_and_deduplication(db_session):
    d = Device(device_id="AI_DEV", name="AI Device", registered_at=time.time())
    db_session.add(d)
    db_session.commit()
    
    # 1. Normal state - no alerts
    tr = TelemetryReading(device_id="AI_DEV", timestamp_ms=int(time.time()*1000), ingested_at=time.time(), sequence_no=1, 
        vib_accel_x=0, vib_accel_y=0, vib_accel_z=0, vib_rms=0.1, temperature_c=35, belt_speed_ms=2.5, motor_current_a=15, 
        local_alert=0, relay_state="CLOSED", wifi_rssi=-50, free_heap_bytes=40000)
    db_session.add(tr)
    db_session.commit()
    evaluate_device_risk(db_session, "AI_DEV")
    db_session.commit()
    assert db_session.query(Alert).count() == 0
    
    # Force the readings to ensure high risk score (temp=75, vib=2.5, current=28)
    tr2 = TelemetryReading(device_id="AI_DEV", timestamp_ms=int(time.time()*1000), ingested_at=time.time(), sequence_no=2, 
        vib_accel_x=0, vib_accel_y=0, vib_accel_z=0, vib_rms=2.5, temperature_c=75, belt_speed_ms=2.5, motor_current_a=28, 
        local_alert=0, relay_state="CLOSED", wifi_rssi=-50, free_heap_bytes=40000)
    db_session.add(tr2)
    db_session.commit()
    evaluate_device_risk(db_session, "AI_DEV")
    db_session.commit()
    assert db_session.query(Alert).count() == 1
    a1 = db_session.query(Alert).first()
    assert a1.severity == "WARNING"
    
    # 3. Deduplication (another warning state)
    tr3 = TelemetryReading(device_id="AI_DEV", timestamp_ms=int(time.time()*1000), ingested_at=time.time(), sequence_no=3, 
        vib_accel_x=0, vib_accel_y=0, vib_accel_z=0, vib_rms=2.5, temperature_c=75, belt_speed_ms=2.5, motor_current_a=28, 
        local_alert=0, relay_state="CLOSED", wifi_rssi=-50, free_heap_bytes=40000)
    db_session.add(tr3)
    db_session.commit()
    evaluate_device_risk(db_session, "AI_DEV")
    db_session.commit()
    assert db_session.query(Alert).count() == 1 # still 1 alert
    
    # 4. Critical state escalation
    tr4 = TelemetryReading(device_id="AI_DEV", timestamp_ms=int(time.time()*1000), ingested_at=time.time(), sequence_no=4, 
        vib_accel_x=0, vib_accel_y=0, vib_accel_z=0, vib_rms=5.0, temperature_c=80, belt_speed_ms=0.0, motor_current_a=50, 
        local_alert=1, relay_state="OPEN", wifi_rssi=-50, free_heap_bytes=40000)
    db_session.add(tr4)
    db_session.commit()
    evaluate_device_risk(db_session, "AI_DEV")
    db_session.commit()
    assert db_session.query(Alert).count() == 2 # new critical alert
    a2 = db_session.query(Alert).order_by(Alert.id.desc()).first()
    assert a2.severity == "CRITICAL"

from unittest.mock import patch
from app.services.telemetry import ingest_telemetry_payload
from app.schemas.telemetry import TelemetryReadingSchema

@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")
def test_telemetry_ingestion_survives_ai_exception(db_session):
    d = Device(device_id="SAFE_DEV", name="Safe Device", registered_at=time.time())
    db_session.add(d)
    db_session.commit()
    
    payload = TelemetryReadingSchema(
        schema_version="1.0",
        device_id="SAFE_DEV",
        timestamp_ms=int(time.time()*1000),
        sequence_no=1,
        sensors={
            "vibration": {"accel_x": 0, "accel_y": 0, "accel_z": 0, "rms": 0, "unit": "g"},
            "temperature": {"value": 0, "unit": "C"},
            "belt_speed": {"value": 0, "unit": "m/s"},
            "motor_current": {"value": 0, "unit": "A"},
            "extra": []
        },
        local_alert={"active": False},
        relay_state="CLOSED",
        wifi_rssi=-50,
        free_heap_bytes=40000
    )
    
    # Mock evaluate_device_risk to raise exception
    with patch("app.services.telemetry.evaluate_device_risk", side_effect=Exception("AI crashed")):
        # Should not raise exception
        ingest_telemetry_payload(db_session, payload)
        db_session.commit()
        
    # Telemetry should be persisted despite AI failure
    assert db_session.query(TelemetryReading).filter_by(device_id="SAFE_DEV").count() == 1
