import pytest
import numpy as np
from packages.cv_pipeline.cv_engine import estimate_visibility, get_proximity, evaluate_risk, VIS_CLEAR_THRESHOLD, VIS_REDUCED_THRESHOLD

def test_visibility_bounds_and_thresholds():
    # 1. Total fog (Flat image)
    flat_frame = np.full((300, 300, 3), 128, dtype=np.uint8)
    score, state = estimate_visibility(flat_frame)
    assert score == 0.0, "Blank image should produce 0.0 visibility score"
    assert state == "LOW", "Score 0.0 must be LOW"
    
    # 2. Perfect contrast / high edge density
    checkerboard = np.zeros((300, 300, 3), dtype=np.uint8)
    # Create artificial high variance and edges
    for i in range(0, 300, 10):
        for j in range(0, 300, 10):
            if (i+j) % 20 == 0:
                checkerboard[i:i+10, j:j+10] = 255
    score, state = estimate_visibility(checkerboard)
    assert score >= VIS_CLEAR_THRESHOLD, "High contrast should be CLEAR"
    assert score <= 1.0, "Score must not exceed 1.0"
    assert state == "CLEAR"
    
    # 3. Intermediate contrast
    gray_frame = np.random.randint(100, 150, (300, 300, 3), dtype=np.uint8)
    score, state = estimate_visibility(gray_frame)
    # This might fall in REDUCED or LOW depending on exactly how noise triggers Canny. 
    # Just asserting it's within bounds.
    assert 0.0 <= score <= 1.0

def test_proximity_boundaries():
    h = 1000
    # FAR: < 15% (height < 150)
    assert get_proximity([0, 100, 100, 249], h) == "FAR"
    
    # MEDIUM: 15-40% (height 150-400)
    assert get_proximity([0, 100, 100, 260], h) == "MEDIUM"
    assert get_proximity([0, 100, 100, 500], h) == "MEDIUM"
    
    # CLOSE: > 40% (height > 400)
    assert get_proximity([0, 100, 100, 501], h) == "CLOSE"
    assert get_proximity([0, 0, 100, 1000], h) == "CLOSE"

def test_risk_rules():
    # SAFE: Clear + No hazards
    risk, _ = evaluate_risk(1.0, "CLEAR", [])
    assert risk == "SAFE"
    
    # SAFE: Clear + Far object
    risk, _ = evaluate_risk(1.0, "CLEAR", [{"class": "vehicle", "proximity": "FAR"}])
    assert risk == "SAFE"
    
    # CAUTION: Reduced vis + no hazards
    risk, codes = evaluate_risk(VIS_REDUCED_THRESHOLD, "REDUCED", [])
    assert risk == "CAUTION"
    assert "REDUCED_VISIBILITY" in codes
    
    # CAUTION: Clear vis + Medium object
    risk, codes = evaluate_risk(1.0, "CLEAR", [{"class": "person", "proximity": "MEDIUM"}])
    assert risk == "CAUTION"
    assert "MEDIUM_PERSON" in codes
    
    # DANGER: Low vis (alone)
    risk, codes = evaluate_risk(0.1, "LOW", [])
    assert risk == "DANGER"
    assert "LOW_VISIBILITY" in codes
    
    # DANGER: Medium object + Reduced visibility
    risk, codes = evaluate_risk(VIS_REDUCED_THRESHOLD, "REDUCED", [{"class": "vehicle", "proximity": "MEDIUM"}])
    assert risk == "DANGER"
    assert "REDUCED_VISIBILITY" in codes
    assert "MEDIUM_VEHICLE" in codes
    
    # DANGER: Close object + Clear visibility
    risk, codes = evaluate_risk(1.0, "CLEAR", [{"class": "vehicle", "proximity": "CLOSE"}])
    assert risk == "DANGER"
    assert "CLOSE_VEHICLE" in codes
    
    # DANGER: Multiple objects where one is close
    risk, _ = evaluate_risk(1.0, "CLEAR", [
        {"class": "person", "proximity": "FAR"},
        {"class": "vehicle", "proximity": "CLOSE"}
    ])
    assert risk == "DANGER"
