from typing import Dict, Any, List

def build_evidence_bundle(
    alert_info: Dict[str, Any], 
    sensor_snapshot: Dict[str, Any], 
    ai_metrics: Dict[str, Any]
) -> Dict[str, Any]:
    """
    Assembles complete auditable alert evidence bundle for dashboard inspection and operator review.
    """
    reasons: List[str] = ai_metrics.get("reasons", [])
    confidence: float = ai_metrics.get("confidence", 0.85)
    severity: str = alert_info.get("severity", "WARNING")
    
    # Recommended operator actions based on severity and reasons
    if severity == "CRITICAL":
        actions = ["EMERGENCY_STOP", "DISPATCH_INSPECTION_CREW", "NOTIFY_MINE_SAFETY_OFFICER"]
    elif severity == "WARNING":
        actions = ["ACKNOWLEDGE", "SCHEDULE_MAINTENANCE_CHECK", "MONITOR_TREND"]
    else:
        actions = ["ACKNOWLEDGE", "LOG_INFORMATIONAL"]

    return {
        "alert_id": alert_info.get("alert_id", "ALT_STUB"),
        "severity": severity,
        "confidence": confidence,
        "reasons": reasons,
        "sensor_evidence": sensor_snapshot,
        "ai_evidence": ai_metrics,
        "primary_risk_factors": ai_metrics.get("primary_risk_factors", []),
        "device_state": alert_info.get("device_state", {}),
        "action_taken": alert_info.get("action_taken", "None"),
        "operator_options": actions,
    }
