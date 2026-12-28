from typing import Dict, Any
import math
from packages.ai_service.config import ai_config

def _safe_normalize(value: float, min_val: float, max_val: float) -> float:
    if value is None or math.isnan(value) or math.isinf(value):
        return 0.0
    if max_val == min_val:
        return 0.0
    norm = (value - min_val) / (max_val - min_val)
    return max(0.0, min(norm, 1.0))

def compute_health_score(
    feature_vector: Dict[str, float], 
    anomaly_score: float,
    anomaly_diagnosis: Dict[str, Any] = None
) -> Dict[str, Any]:
    vib = feature_vector.get("vibration_rms", 0.0) or 0.0
    temp = feature_vector.get("temperature_c", 0.0) or 0.0
    speed = feature_vector.get("belt_speed_ms", 0.0) or 0.0
    current = feature_vector.get("motor_current_a", 0.0) or 0.0
    vib_trend = feature_vector.get("vibration_trend", 0.0) or 0.0
    temp_trend = feature_vector.get("temperature_trend", 0.0) or 0.0
    
    vib_risk = _safe_normalize(vib, 0.1, 2.5)
    temp_risk = _safe_normalize(temp, 35.0, 75.0)
    
    speed_deviation = abs(speed - 2.5) if speed is not None and not math.isnan(speed) else 0.0
    speed_risk = _safe_normalize(speed_deviation, 0.0, 2.0)
    
    current_risk = _safe_normalize(current, 15.0, 28.0)
    trend_risk = _safe_normalize(vib_trend, 0.0, 0.5)
    anom_risk = _safe_normalize(anomaly_score, 0.0, 1.0)
    
    # Weighted risk contributions
    c_vib = vib_risk * ai_config.W_VIB
    c_temp = temp_risk * ai_config.W_TEMP
    c_speed = speed_risk * ai_config.W_SPEED
    c_current = current_risk * ai_config.W_CURRENT
    c_anom = anom_risk * ai_config.W_ANOMALY
    c_trend = trend_risk * ai_config.W_TREND

    total_risk = c_vib + c_temp + c_speed + c_current + c_anom + c_trend
    total_risk = max(0.0, min(total_risk, 1.0))
    health_score = 100.0 * (1.0 - total_risk)
    
    # State mapping
    # Anomaly-driven state (per AI_SPEC configurable thresholds)
    anom_score = anomaly_score if anomaly_score is not None and not math.isnan(anomaly_score) else 0.0
    if anom_score >= ai_config.IF_CRITICAL_THRESHOLD:
        anom_state = "CRITICAL"
    elif anom_score >= ai_config.IF_HIGH_RISK_THRESHOLD:
        anom_state = "HIGH_RISK"
    elif anom_score >= ai_config.IF_ANOMALY_THRESHOLD:
        anom_state = "EARLY_ANOMALY"
    else:
        anom_state = "NORMAL"

    # Total-risk driven state
    if total_risk >= 0.85:
        risk_state = "CRITICAL"
    elif total_risk >= 0.65:
        risk_state = "HIGH_RISK"
    elif total_risk >= 0.35:
        risk_state = "WARNING"
    else:
        risk_state = "NORMAL"

    # Merge max severity
    states_order = ["NORMAL", "EARLY_ANOMALY", "WARNING", "HIGH_RISK", "CRITICAL"]
    idx = max(states_order.index(anom_state), states_order.index(risk_state))
    state = states_order[idx]

    # Explainability: Calculate factor contributions and human-readable reasons
    factor_contributions = [
        {"factor": "vibration", "weight": ai_config.W_VIB, "raw_risk": vib_risk, "weighted_contribution": c_vib},
        {"factor": "temperature", "weight": ai_config.W_TEMP, "raw_risk": temp_risk, "weighted_contribution": c_temp},
        {"factor": "speed", "weight": ai_config.W_SPEED, "raw_risk": speed_risk, "weighted_contribution": c_speed},
        {"factor": "current", "weight": ai_config.W_CURRENT, "raw_risk": current_risk, "weighted_contribution": c_current},
        {"factor": "anomaly", "weight": ai_config.W_ANOMALY, "raw_risk": anom_risk, "weighted_contribution": c_anom},
        {"factor": "trend", "weight": ai_config.W_TREND, "raw_risk": trend_risk, "weighted_contribution": c_trend},
    ]
    
    # Calculate percentage contributions of each factor to total risk
    primary_risk_factors = []
    for fc in factor_contributions:
        pct = (fc["weighted_contribution"] / total_risk * 100.0) if total_risk > 0 else 0.0
        primary_risk_factors.append({
            "factor": fc["factor"],
            "raw_risk": round(fc["raw_risk"], 4),
            "contribution_pct": round(pct, 1)
        })
    primary_risk_factors.sort(key=lambda x: x["contribution_pct"], reverse=True)

    # Detailed human-readable explainability reasons
    reasons = []
    if vib >= 2.5:
        reasons.append(f"Vibration RMS critically high at {vib:.2f}g (threshold: 2.50g)")
    elif vib >= 1.5:
        reasons.append(f"Elevated vibration RMS at {vib:.2f}g (warning limit: 1.50g)")

    if temp >= 75.0:
        reasons.append(f"Bearing temperature critically high at {temp:.1f}°C (threshold: 75.0°C)")
    elif temp >= 65.0:
        reasons.append(f"Elevated bearing temperature at {temp:.1f}°C (warning limit: 65.0°C)")

    if vib_trend >= 0.05:
        reasons.append(f"Rapid vibration increase detected (+{vib_trend:.3f} g/sample trend)")
    if temp_trend >= 0.05:
        reasons.append(f"Thermal escalation detected (+{temp_trend:.3f} °C/sample trend)")

    if current >= 28.0:
        reasons.append(f"Motor current critically overloaded at {current:.1f}A (threshold: 28.0A)")
    elif current >= 22.0:
        reasons.append(f"Motor current elevated at {current:.1f}A (warning limit: 22.0A)")

    if speed_deviation >= 1.0:
        reasons.append(f"Substantial belt speed deviation: {speed:.2f} m/s (nominal: 2.50 m/s)")
    elif speed_deviation >= 0.5:
        reasons.append(f"Belt speed variance: {speed:.2f} m/s (nominal: 2.50 m/s)")

    if anom_score >= ai_config.IF_ANOMALY_THRESHOLD:
        reasons.append(f"IsolationForest multivariate anomaly detected (anomaly score: {anom_score:.2f} >= {ai_config.IF_ANOMALY_THRESHOLD})")

    if not reasons and state != "NORMAL":
        reasons.append(f"Composite equipment risk score elevated to {total_risk:.2f}")

    # Calculate empirical confidence level
    # Driven by data completeness and signal margin relative to decision thresholds
    confidence_base = 0.75
    if anomaly_diagnosis and "confidence" in anomaly_diagnosis:
        confidence = float(anomaly_diagnosis["confidence"])
    else:
        # Distance margin from 0.35/0.65/0.85 threshold boundaries
        margin = min(abs(total_risk - 0.35), abs(total_risk - 0.65), abs(total_risk - 0.85))
        confidence = confidence_base + min(0.22, margin * 0.5)

    # Concise one-sentence summary for operator alert
    if state in ["CRITICAL", "HIGH_RISK"]:
        alert_summary = f"CRITICAL: {reasons[0]}" if reasons else "CRITICAL: Multiple operational parameters exceeded safety limits"
    elif state in ["WARNING", "EARLY_ANOMALY"]:
        alert_summary = f"WARNING: {reasons[0]}" if reasons else "WARNING: Operational parameter elevated"
    else:
        alert_summary = "Equipment operating within safe nominal parameters"

    return {
        "health_score": round(health_score, 2),
        "total_risk": round(total_risk, 4),
        "risk_level": state,
        "anomaly_score": round(anom_score, 4),
        "confidence": round(float(confidence), 4),
        "primary_risk_factors": primary_risk_factors,
        "reasons": reasons,
        "alert_summary": alert_summary,
        "feature_risks": {
            "vibration": round(vib_risk, 4),
            "temperature": round(temp_risk, 4),
            "speed": round(speed_risk, 4),
            "current": round(current_risk, 4)
        }
    }
