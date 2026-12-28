import pytest
import time
from sqlalchemy.orm import Session
from fastapi.testclient import TestClient

from packages.ai_service.pipeline.feature_extractor import extract_features
from packages.ai_service.pipeline.tier2_anomaly import score_anomaly, diagnose_anomaly
from packages.ai_service.pipeline.tier3_risk_scorer import compute_health_score
from packages.ai_service.pipeline.evidence_builder import build_evidence_bundle
from packages.cv_pipeline.cv_engine import evaluate_risk, evaluate_risk_detailed
from packages.simulator.scenarios.scenarios import get_scenario_payload, get_realistic_telemetry_window
from app.models.device import Device
from app.models.alert import Alert


def test_explainable_anomaly_diagnostics():
    """Verify IsolationForest returns statistical diagnostics, z-scores, and bounded confidence."""
    # 1. Normal baseline telemetry
    normal_features = {
        "vibration_rms": 0.10,
        "temperature_c": 35.2,
        "belt_speed_ms": 2.50,
        "motor_current_a": 15.1,
        "vibration_trend": 0.0,
        "temperature_trend": 0.0,
        "speed_deviation": 0.0,
        "current_spike": 0.0,
    }
    normal_diag = diagnose_anomaly(normal_features)
    assert 0.0 <= normal_diag["anomaly_score"] < 0.40
    assert normal_diag["is_anomaly"] is False
    assert 0.50 <= normal_diag["confidence"] <= 1.0
    assert normal_diag["deviation_count"] == 0

    # 2. Extreme anomalous telemetry
    anom_features = {
        "vibration_rms": 3.80,
        "temperature_c": 79.5,
        "belt_speed_ms": 0.50,
        "motor_current_a": 31.0,
        "vibration_trend": 0.15,
        "temperature_trend": 0.20,
        "speed_deviation": 2.0,
        "current_spike": 16.0,
    }
    anom_diag = diagnose_anomaly(anom_features)
    assert anom_diag["anomaly_score"] > 0.55
    assert anom_diag["is_anomaly"] is True
    assert 0.70 <= anom_diag["confidence"] <= 1.0
    assert anom_diag["deviation_count"] > 0

    # Verify deviating feature structure
    dev_names = [d["feature"] for d in anom_diag["deviating_features"]]
    assert "vibration_rms" in dev_names
    assert "temperature_c" in dev_names
    for dev in anom_diag["deviating_features"]:
        assert abs(dev["z_score"]) >= 1.8
        assert dev["direction"] in ["HIGH", "LOW", "RISING", "FALLING"]
        assert dev["severity"] in ["WARNING", "CRITICAL"]

    # 3. Backward compatibility of score_anomaly
    score = score_anomaly(normal_features)
    assert isinstance(score, float)
    assert score == normal_diag["anomaly_score"]


def test_explainable_health_scoring_and_reasons():
    """Verify tier3 risk scorer produces explainable factor rankings, clear reasons, and alert summaries."""
    # 1. Normal operating scenario
    normal_f = {
        "vibration_rms": 0.11,
        "temperature_c": 35.5,
        "belt_speed_ms": 2.50,
        "motor_current_a": 15.0,
        "vibration_trend": 0.0,
        "temperature_trend": 0.0,
    }
    normal_res = compute_health_score(normal_f, anomaly_score=0.05)
    assert normal_res["health_score"] >= 90.0
    assert normal_res["risk_level"] == "NORMAL"
    assert len(normal_res["reasons"]) == 0
    assert "safe" in normal_res["alert_summary"].lower() or "nominal" in normal_res["alert_summary"].lower()

    # 2. Elevated temperature and vibration (Warning level)
    warn_f = {
        "vibration_rms": 1.75,   # Above 1.5 warn threshold
        "temperature_c": 68.5,   # Above 65 warn threshold
        "belt_speed_ms": 2.45,
        "motor_current_a": 21.0,
        "vibration_trend": 0.06,  # Rapid increase
        "temperature_trend": 0.02,
    }
    warn_res = compute_health_score(warn_f, anomaly_score=0.45)
    assert warn_res["risk_level"] in ["WARNING", "HIGH_RISK"]
    assert len(warn_res["reasons"]) >= 2
    
    # Check that reasons contain specific physical values
    reasons_text = " ".join(warn_res["reasons"])
    assert "1.75" in reasons_text or "vibration" in reasons_text.lower()
    assert "68.5" in reasons_text or "temperature" in reasons_text.lower()
    assert "WARNING:" in warn_res["alert_summary"]

    # Check primary risk factors ranking
    factors = warn_res["primary_risk_factors"]
    assert len(factors) > 0
    # Factors should be sorted by contribution_pct descending
    for i in range(len(factors) - 1):
        assert factors[i]["contribution_pct"] >= factors[i + 1]["contribution_pct"]

    # 3. Critical failure cascade
    crit_f = {
        "vibration_rms": 2.85,   # Above 2.5 crit
        "temperature_c": 78.0,   # Above 75 crit
        "belt_speed_ms": 0.50,   # Slip
        "motor_current_a": 29.5, # Overload > 28
        "vibration_trend": 0.10,
        "temperature_trend": 0.12,
    }
    crit_res = compute_health_score(crit_f, anomaly_score=0.92)
    assert crit_res["risk_level"] == "CRITICAL"
    assert crit_res["health_score"] < 40.0
    assert "CRITICAL:" in crit_res["alert_summary"]
    assert 0.70 <= crit_res["confidence"] <= 1.0


def test_cv_risk_explainability_and_confidence():
    """Verify CV risk engine detailed output, confidence calculation, and backward compatibility."""
    # 1. Clear & Safe
    risk, codes, details = evaluate_risk_detailed(0.95, "CLEAR", [])
    assert risk == "SAFE"
    assert codes == []
    assert 0.85 <= details["confidence"] <= 1.0
    assert "PROCEED" in details["advisory"]

    # 2. Medium-distance obstacle under CLEAR visibility -> CAUTION
    objects_caution = [
        {"class": "person", "confidence": 0.88, "proximity": "MEDIUM", "bbox": [100, 100, 200, 250]}
    ]
    risk_c, codes_c, details_c = evaluate_risk_detailed(1.0, "CLEAR", objects_caution)
    assert risk_c == "CAUTION"
    assert "MEDIUM_PERSON" in codes_c
    assert 0.70 <= details_c["confidence"] <= 1.0
    assert "REDUCE_SPEED" in details_c["advisory"]
    assert any("person" in r.lower() for r in details_c["detailed_reasons"])

    # 3. Compound Hazard: Medium obstacle + REDUCED visibility -> DANGER
    risk_comp, codes_comp, details_comp = evaluate_risk_detailed(0.40, "REDUCED", objects_caution)
    assert risk_comp == "DANGER"
    assert "REDUCED_VISIBILITY" in codes_comp
    assert "MEDIUM_PERSON" in codes_comp
    assert "EMERGENCY_STOP" in details_comp["advisory"]

    # 4. Low visibility with close vehicle -> DANGER
    objects_danger = [
        {"class": "vehicle", "confidence": 0.94, "proximity": "CLOSE", "bbox": [50, 50, 400, 400]}
    ]
    risk_d, codes_d, details_d = evaluate_risk_detailed(0.18, "LOW", objects_danger)
    assert risk_d == "DANGER"
    assert "CLOSE_VEHICLE" in codes_d
    assert "LOW_VISIBILITY" in codes_d
    assert "EMERGENCY_STOP" in details_d["advisory"]
    assert any("close" in r.lower() for r in details_d["detailed_reasons"])

    # 5. Backward compatibility: evaluate_risk returns exactly 2-tuple
    tuple_res = evaluate_risk(0.18, "LOW", objects_danger)
    assert isinstance(tuple_res, tuple)
    assert len(tuple_res) == 2
    assert tuple_res[0] == "DANGER"
    assert "CLOSE_VEHICLE" in tuple_res[1]


def test_evidence_builder():
    """Verify auditable evidence bundle contains operator actions, confidence, and reasons."""
    alert_info = {"alert_id": "ALT_TEST_001", "severity": "CRITICAL", "device_state": {"online": True}}
    sensor_snapshot = {"vib_rms": 2.6, "temperature_c": 77.0}
    ai_metrics = {
        "confidence": 0.94,
        "reasons": ["Vibration critically high at 2.60g", "Bearing temperature at 77.0°C"],
        "primary_risk_factors": [{"factor": "vibration", "contribution_pct": 45.0}]
    }
    bundle = build_evidence_bundle(alert_info, sensor_snapshot, ai_metrics)
    assert bundle["alert_id"] == "ALT_TEST_001"
    assert bundle["severity"] == "CRITICAL"
    assert bundle["confidence"] == 0.94
    assert len(bundle["reasons"]) == 2
    assert "EMERGENCY_STOP" in bundle["operator_options"]
    assert bundle["sensor_evidence"]["vib_rms"] == 2.6


def test_alerts_api_includes_explainable_evidence(client: TestClient, db_session: Session, auth_headers: dict):
    """End-to-end API test: safety loop alert sync produces an alert containing structured reasons evidence."""
    from unittest.mock import patch
    from app.services.safety import SafetyState
    from app.services.safety_loop import sync_alerts
    dev_id = f"EXP_DEV_{int(time.time() * 1000)}"
    dev = Device(device_id=dev_id, name="Explainability Test Vehicle", registered_at=time.time())
    db_session.add(dev)
    db_session.commit()

    # Ingest CV hazard telemetry
    cv_payload = {
        "schema_version": "2.0",
        "device_id": dev_id,
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": 101,
        "pipeline_status": "HEALTHY",
        "vision": {
            "visibility_score": 0.25,
            "visibility_state": "LOW",
            "objects": [
                {
                    "class": "vehicle",
                    "confidence": 0.93,
                    "bbox": [50, 50, 420, 430],
                    "proximity": "CLOSE"
                }
            ]
        },
        "risk_state": "DANGER",
        "reason_codes": ["LOW_VISIBILITY", "CLOSE_VEHICLE"]
    }
    res_ingest = client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json=cv_payload, headers=auth_headers)
    assert res_ingest.status_code == 202

    safety = SafetyState()
    with patch("app.services.safety_loop.settings.vehicle_id", dev_id):
        safety.update_cv("HEALTHY", "LOW", [{"class": "vehicle", "proximity": "CLOSE"}])
        safety.update_range(200, True)
        state, reasons = safety.evaluate()
        assert state == "DANGER"
        sync_alerts(db_session, state, reasons)

    # Query /api/v1/alerts
    res_alerts = client.get(f"/api/v1/alerts?device_id={dev_id}", headers=auth_headers)
    assert res_alerts.status_code == 200
    alerts_data = res_alerts.json()["alerts"]
    assert len(alerts_data) == 1

    alert = alerts_data[0]
    assert alert["severity"] == "CRITICAL"
    assert alert["type"] == "DANGER"
    assert "[DANGER]" in alert["message"]
    assert "LOW_VISIBILITY" in alert["message"]
    assert "CLOSE_VEHICLE" in alert["message"]

    # Verify structured evidence snapshot from safety_loop.sync_alerts
    assert "evidence" in alert
    evidence = alert["evidence"]
    assert evidence is not None
    assert "LOW_VISIBILITY" in evidence["reasons"]
    assert "CLOSE_VEHICLE" in evidence["reasons"]


def test_realistic_mine_simulation_scenarios():
    """Verify newly added realistic mine-safety scenarios generate valid payloads and sequences."""
    # 1. Haul truck in heavy dust
    payload_haul = get_scenario_payload("MINE_DEMO_01", "HAUL_TRUCK_DUST_APPROACH")
    assert payload_haul["vision"]["visibility_state"] == "LOW"
    assert payload_haul["risk_state"] == "DANGER"
    assert any(o["class"] == "vehicle" and o["proximity"] == "CLOSE" for o in payload_haul["vision"]["objects"])

    # 2. Personnel crossing in fog
    payload_fog = get_scenario_payload("MINE_DEMO_02", "PERSONNEL_CROSSING_FOG")
    assert payload_fog["vision"]["visibility_state"] == "REDUCED"
    assert payload_fog["risk_state"] == "CAUTION"
    assert any(o["class"] == "person" and o["proximity"] == "MEDIUM" for o in payload_fog["vision"]["objects"])

    # 3. Post-blast multi-hazard
    payload_blast = get_scenario_payload("MINE_DEMO_03", "BLAST_ZONE_MULTIPLE_HAZARDS")
    assert payload_blast["vision"]["visibility_state"] == "LOW"
    assert payload_blast["risk_state"] == "DANGER"
    assert len(payload_blast["vision"]["objects"]) == 2

    # 4. Realistic sensor telemetry windows
    norm_window = get_realistic_telemetry_window("NORMAL_PRODUCTION", count=10)
    assert len(norm_window) == 10
    features_norm = extract_features(norm_window)
    assert 0.08 <= features_norm["vibration_rms"] <= 0.16
    assert 34.0 <= features_norm["temperature_c"] <= 38.0

    jam_window = get_realistic_telemetry_window("CRITICAL_BEARING_JAM", count=10)
    features_jam = extract_features(jam_window)
    assert features_jam["vibration_rms"] > 2.0
    assert features_jam["temperature_c"] > 70.0
    assert features_jam["motor_current_a"] > 25.0


def test_no_fabricated_metrics():
    """Verify that all confidence levels and anomaly metrics are empirically bounded without fabricated numbers."""
    for vib in [0.1, 0.5, 1.2, 1.8, 2.5, 3.2]:
        for temp in [35.0, 50.0, 66.0, 78.0]:
            f = {
                "vibration_rms": vib,
                "temperature_c": temp,
                "belt_speed_ms": 2.5,
                "motor_current_a": 15.0,
                "vibration_trend": 0.01,
                "temperature_trend": 0.01
            }
            diag = diagnose_anomaly(f)
            assert 0.0 <= diag["anomaly_score"] <= 1.0
            assert 0.50 <= diag["confidence"] <= 1.0

            res = compute_health_score(f, diag["anomaly_score"], anomaly_diagnosis=diag)
            assert 0.0 <= res["confidence"] <= 1.0
            assert 0.0 <= res["health_score"] <= 100.0
            assert 0.0 <= res["total_risk"] <= 1.0
