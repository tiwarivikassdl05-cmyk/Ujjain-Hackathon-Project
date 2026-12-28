import time
import json
import uuid
import logging
from typing import List, Dict, Any
from sqlalchemy.orm import Session
from app.models.device import Device
from app.models.alert import Alert
from app.models.telemetry import TelemetryReading
from packages.ai_service.pipeline.feature_extractor import extract_features
from packages.ai_service.pipeline.tier2_anomaly import score_anomaly, diagnose_anomaly
from packages.ai_service.pipeline.tier3_risk_scorer import compute_health_score
from packages.cv_pipeline.cv_engine import evaluate_risk_detailed

logger = logging.getLogger("RiskEngine")

def evaluate_device_risk(db: Session, device_id: str):
    recent_readings = db.query(TelemetryReading)\
        .filter(TelemetryReading.device_id == device_id)\
        .order_by(TelemetryReading.timestamp_ms.desc())\
        .limit(10).all()
        
    if not recent_readings:
        return
        
    recent_readings.reverse()
    
    window_dicts = []
    for r in recent_readings:
        window_dicts.append({
            "vib_rms": r.vib_rms,
            "temperature_c": r.temperature_c,
            "belt_speed_ms": r.belt_speed_ms,
            "motor_current_a": r.motor_current_a,
            "local_alert": r.local_alert,
            "relay_state": r.relay_state
        })
        
    features = extract_features(window_dicts)
    anomaly_result = diagnose_anomaly(features)
    anomaly_score = anomaly_result["anomaly_score"]
    risk_result = compute_health_score(features, anomaly_score, anomaly_diagnosis=anomaly_result)
    risk_level = risk_result["risk_level"]
    confidence = risk_result.get("confidence", 0.85)
    alert_summary = risk_result.get("alert_summary", f"AI detected {risk_level} state")
    reasons = risk_result.get("reasons", [])
    
    latest = recent_readings[-1]
    hardware_stopped = (latest.relay_state == "OPEN" or latest.local_alert == 1)
    
    if hardware_stopped:
        risk_level = "EMERGENCY_STOP"
    
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if db_device:
        db_device.health_score = risk_result["health_score"]
        
    if risk_level in ["NORMAL", "EARLY_ANOMALY"]:
        update_hardware_state(db, device_id)
        return

    active_alerts = db.query(Alert)\
        .filter(Alert.device_id == device_id, Alert.status == "ACTIVE")\
        .order_by(Alert.created_at.desc()).all()
        
    current_severity = "WARNING" if risk_level == "WARNING" else ("CRITICAL" if risk_level in ["CRITICAL", "EMERGENCY_STOP"] else "WARNING")
    if risk_level == "HIGH_RISK":
        current_severity = "WARNING"
        
    highest_existing_severity = None
    for a in active_alerts:
        if a.severity == "CRITICAL":
            highest_existing_severity = "CRITICAL"
            break
        if a.severity == "WARNING":
            highest_existing_severity = "WARNING"
            
    if highest_existing_severity == "CRITICAL" and current_severity in ["WARNING", "CRITICAL"]:
        return
        
    if highest_existing_severity == "WARNING" and current_severity == "WARNING":
        return
        
    alert_id = f"ALT_{int(time.time()*1000)}_{uuid.uuid4().hex[:6]}"
    
    reasons_str = "; ".join(reasons[:2]) if reasons else f"Risk index elevated to {risk_result.get('total_risk', 0.0):.2f}"
    if hardware_stopped:
        message = f"[EMERGENCY_STOP] Hardware local safety circuit triggered shutdown (relay: {latest.relay_state}, alert: {latest.local_alert})."
    else:
        message = f"[{current_severity}] {alert_summary} (Confidence: {int(confidence*100)}%). Drivers: {reasons_str}"
        
    snapshot = {
        "features": features,
        "risk_result": risk_result,
        "anomaly_diagnosis": anomaly_result,
        "confidence": confidence,
        "reasons": reasons,
        "primary_risk_factors": risk_result.get("primary_risk_factors", [])
    }
    
    new_alert = Alert(
        alert_id=alert_id,
        device_id=device_id,
        severity=current_severity,
        type=risk_level,
        message=message,
        sensor_snapshot=json.dumps(snapshot),
        status="ACTIVE",
        created_at=time.time()
    )
    db.add(new_alert)
    db.flush()
    update_hardware_state(db, device_id)

def evaluate_cv_risk(db: Session, device_id: str, cv_reading):
    """
    Evaluates explainable risk state from CV telemetry and triggers appropriate alerts with clear reasons.
    """
    risk_level = cv_reading.risk_state
    
    if risk_level == "SAFE":
        # Only resolve CV alerts
        active_cv_alerts = db.query(Alert)\
            .filter(Alert.device_id == device_id, Alert.status == "ACTIVE", Alert.alert_id.like("ALT_CV_%")).all()
        for a in active_cv_alerts:
            a.status = "RESOLVED"
            a.resolved_at = time.time()
        db.flush()
        update_hardware_state(db, device_id)
        return

    current_severity = "WARNING" if risk_level == "CAUTION" else "CRITICAL"
    
    active_cv_alerts = db.query(Alert)\
        .filter(Alert.device_id == device_id, Alert.status == "ACTIVE", Alert.alert_id.startswith("ALT_CV_"))\
        .order_by(Alert.created_at.desc()).all()
        
    highest_existing_severity = None
    for a in active_cv_alerts:
        if a.severity == "CRITICAL":
            highest_existing_severity = "CRITICAL"
            break
        if a.severity == "WARNING":
            highest_existing_severity = "WARNING"
            
    if highest_existing_severity == "CRITICAL" and current_severity in ["WARNING", "CRITICAL"]:
        return
        
    if highest_existing_severity == "WARNING" and current_severity == "WARNING":
        return
        
    alert_id = f"ALT_CV_{int(time.time()*1000)}_{uuid.uuid4().hex[:6]}"
    
    # Obtain explainable CV diagnostics
    _, _, cv_details = evaluate_risk_detailed(
        cv_reading.visibility_score,
        cv_reading.visibility_state,
        cv_reading.objects_json or []
    )
    
    confidence = cv_details.get("confidence", 0.85)
    detailed_reasons = cv_details.get("detailed_reasons", [])
    advisory = cv_details.get("advisory", "Exercise caution.")
    
    reasons_str = "; ".join(detailed_reasons) if detailed_reasons else ", ".join(cv_reading.reason_codes or [])
    if not reasons_str:
        reasons_str = f"Visual assessment state: {risk_level}"
        
    if current_severity == "CRITICAL":
        message = f"[CRITICAL HAZARD] {reasons_str} (Confidence: {int(confidence*100)}%). Advisory: {advisory}"
    else:
        message = f"[WARNING CAUTION] {reasons_str} (Confidence: {int(confidence*100)}%). Advisory: {advisory}"
        
    snapshot = {
        "pipeline_status": cv_reading.pipeline_status,
        "visibility_state": cv_reading.visibility_state,
        "visibility_score": cv_reading.visibility_score,
        "confidence": confidence,
        "reasons": detailed_reasons if detailed_reasons else (cv_reading.reason_codes or []),
        "advisory": advisory,
        "objects": cv_reading.objects_json
    }
    
    new_alert = Alert(
        alert_id=alert_id,
        device_id=device_id,
        severity=current_severity,
        type=risk_level,
        message=message,
        sensor_snapshot=json.dumps(snapshot),
        status="ACTIVE",
        created_at=time.time()
    )
    db.add(new_alert)
    db.flush()
    update_hardware_state(db, device_id)
    # Resolve any lower‑severity active CV alerts (e.g., WARNING) when a higher‑severity alert is generated
    if current_severity == "CRITICAL":
        lower_alerts = db.query(Alert).filter(
            Alert.device_id == device_id,
            Alert.status == "ACTIVE",
            Alert.alert_id.like("ALT_CV_%"),
            Alert.severity == "WARNING"
        ).all()
        for la in lower_alerts:
            la.status = "RESOLVED"
            la.resolved_at = time.time()



def update_hardware_state(db: Session, device_id: str):
    try:
        from app.models.alert import Alert
        assoc_device = "CAM_MINE_01" if device_id == "device001" else "device001"
        all_active = db.query(Alert).filter(Alert.device_id.in_([device_id, assoc_device]), Alert.status == "ACTIVE").all()
        overall = "SAFE"
        for a in all_active:
            if a.severity == "CRITICAL":
                overall = "CRITICAL"
                break
            elif a.severity == "WARNING":
                if overall == "SAFE":
                    overall = "CAUTION"
        from app.config import settings
        import paho.mqtt.publish as publish
        import json
        target_device = "device001" if device_id == "CAM_MINE_01" else device_id
        topic = f"mineguard/{target_device}/cmd/risk"
        payload = json.dumps({"risk_state": overall})
        publish.single(topic, payload=payload, hostname=settings.mqtt_host, port=settings.mqtt_port, qos=1)
    except Exception as e:
        logger.error(f"Failed to publish hardware risk: {e}")
