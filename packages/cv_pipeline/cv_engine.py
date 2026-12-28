import cv2
import numpy as np

# Configurable constants for visibility thresholds
VIS_CLEAR_THRESHOLD = 0.6
VIS_REDUCED_THRESHOLD = 0.3

# SSD MobileNet classes
CLASSES = ["background", "aeroplane", "bicycle", "bird", "boat",
           "bottle", "bus", "car", "cat", "chair", "cow", "diningtable",
           "dog", "horse", "motorbike", "person", "pottedplant", "sheep",
           "sofa", "train", "tvmonitor"]

# Mapped to SIH26007 Prototype Classes
CLASS_MAP = {
    "car": "vehicle",
    "bus": "vehicle",
    "motorbike": "vehicle",
    "person": "person"
}

def estimate_visibility(frame):
    """
    Estimates visibility using a combination of grayscale standard deviation (contrast)
    and Canny edge density.
    Returns: visibility_score (0.0 to 1.0) and state (CLEAR, REDUCED, LOW).
    
    The heuristic is designed to respond to reductions in contrast and edge structure associated with degraded visibility.
    """
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    std_dev = np.std(gray)
    
    # Edge density
    edges = cv2.Canny(gray, 50, 150)
    edge_density = np.sum(edges > 0) / float(edges.shape[0] * edges.shape[1])
    
    # Normalize heuristics
    std_score = np.clip((std_dev - 15.0) / 45.0, 0.0, 1.0)
    edge_score = np.clip(edge_density / 0.04, 0.0, 1.0) # 4% edge density is considered high structure
    
    # Combined score
    score = float((std_score * 0.7) + (edge_score * 0.3))
    
    if score >= VIS_CLEAR_THRESHOLD:
        state = "CLEAR"
    elif score >= VIS_REDUCED_THRESHOLD:
        state = "REDUCED"
    else:
        state = "LOW"
        
    return score, state

def get_proximity(bbox, frame_height):
    """
    Estimates proximity based purely on relative bounding box height.
    FAR < 15%, MEDIUM 15-40%, CLOSE > 40%.
    
    WARNING: This is frame-relative geometry, NOT physical metres.
    """
    startY, endY = bbox[1], bbox[3]
    h = endY - startY
    ratio = h / float(frame_height)
    
    if ratio > 0.40:
        return "CLOSE"
    elif ratio > 0.15:
        return "MEDIUM"
    else:
        return "FAR"

def evaluate_risk_detailed(visibility_score, visibility_state, objects):
    """
    MineGuard AI Explainable Deterministic Risk Engine.
    Computes risk state, reason codes, detailed human-readable explanations,
    data-grounded confidence levels, and recommended operator advisories.
    
    DANGER = LOW vis OR CLOSE obj OR (MEDIUM obj + REDUCED/LOW vis)
    CAUTION = REDUCED vis OR MEDIUM obj
    SAFE = CLEAR vis + no CLOSE/MEDIUM objects
    """
    reason_codes = []
    detailed_reasons = []
    hazard_confidences = []

    has_close = any(o["proximity"] == "CLOSE" for o in objects)
    has_medium = any(o["proximity"] == "MEDIUM" for o in objects)
    
    vis_val = visibility_score if visibility_score is not None else 1.0
    if visibility_state == "LOW":
        reason_codes.append("LOW_VISIBILITY")
        detailed_reasons.append(f"Atmospheric visibility critically low (score: {vis_val:.2f} < {VIS_REDUCED_THRESHOLD}) - extreme fog/dust impairment")
    elif visibility_state == "REDUCED":
        reason_codes.append("REDUCED_VISIBILITY")
        detailed_reasons.append(f"Atmospheric visibility reduced (score: {vis_val:.2f} < {VIS_CLEAR_THRESHOLD}) - decreased field of view")
        
    for o in objects:
        prox = o.get("proximity", "FAR")
        cls_name = o.get("class", "object")
        conf = float(o.get("confidence", 0.85))
        if prox == "CLOSE":
            reason_codes.append(f"CLOSE_{cls_name.upper()}")
            detailed_reasons.append(f"{cls_name.capitalize()} detected in CLOSE proximity (confidence: {conf:.1%})")
            hazard_confidences.append(conf)
        elif prox == "MEDIUM":
            reason_codes.append(f"MEDIUM_{cls_name.upper()}")
            detailed_reasons.append(f"{cls_name.capitalize()} detected at MEDIUM distance in operating perimeter (confidence: {conf:.1%})")
            hazard_confidences.append(conf)

    # Deterministic Risk Evaluation
    if visibility_state == "LOW" or has_close or (has_medium and visibility_state != "CLEAR"):
        risk_state = "DANGER"
    elif visibility_state == "REDUCED" or has_medium:
        risk_state = "CAUTION"
    else:
        risk_state = "SAFE"

    # Calculate data-grounded assessment confidence
    if hazard_confidences:
        # Confidence reflects empirical detector confidences of active hazards
        mean_haz_conf = sum(hazard_confidences) / len(hazard_confidences)
        assessment_conf = 0.70 + (mean_haz_conf * 0.25)
    else:
        # Baseline confidence based on visibility heuristic clarity
        assessment_conf = 0.85 + (min(vis_val, 1.0) * 0.12)
    assessment_conf = round(min(max(assessment_conf, 0.70), 0.99), 4)

    # Operational advisory based on evaluated risk state
    if risk_state == "DANGER":
        advisory = "EMERGENCY_STOP: Immediate collision or zero-visibility hazard. Engage vehicle brakes and sound horn."
    elif risk_state == "CAUTION":
        advisory = "REDUCE_SPEED: Maximum 15 km/h. Maintain elevated distance and engage auxiliary fog lighting."
    else:
        advisory = "PROCEED: Haul route clear under nominal visual conditions."

    unique_reason_codes = list(set(reason_codes))
    
    details = {
        "risk_state": risk_state,
        "reason_codes": unique_reason_codes,
        "detailed_reasons": detailed_reasons,
        "confidence": assessment_conf,
        "advisory": advisory,
        "visibility_score": round(vis_val, 4),
        "visibility_state": visibility_state,
        "hazard_count": len(hazard_confidences)
    }

    return risk_state, unique_reason_codes, details

def evaluate_risk(visibility_score, visibility_state, objects):
    """
    MineGuard AI Deterministic Risk Engine (Standard 2-Tuple interface).
    DANGER = LOW vis OR CLOSE obj OR (MEDIUM obj + REDUCED/LOW vis)
    CAUTION = REDUCED vis OR MEDIUM obj
    SAFE = CLEAR vis + no CLOSE/MEDIUM objects
    """
    risk_state, reason_codes, _ = evaluate_risk_detailed(visibility_score, visibility_state, objects)
    return risk_state, reason_codes

