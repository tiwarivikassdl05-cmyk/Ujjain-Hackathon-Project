import time

_sequence_counter = {}

def get_next_sequence(device_id: str) -> int:
    if device_id not in _sequence_counter:
        _sequence_counter[device_id] = 1000
    _sequence_counter[device_id] += 1
    return _sequence_counter[device_id]

def get_scenario_payload(device_id: str, scenario: str):
    timestamp = int(time.time() * 1000)
    seq = get_next_sequence(device_id)

    base = {
        "schema_version": "2.0",
        "device_id": device_id,
        "timestamp_ms": timestamp,
        "sequence_no": seq,
        "pipeline_status": "HEALTHY",
        "vision": {
            "visibility_score": 1.0,
            "visibility_state": "CLEAR",
            "objects": []
        },
        "risk_state": "SAFE",
        "reason_codes": []
    }
    
    if scenario == "CLEAR_SAFE":
        pass
    elif scenario == "REDUCED_VISIBILITY":
        base["vision"]["visibility_score"] = 0.4
        base["vision"]["visibility_state"] = "REDUCED"
        base["risk_state"] = "CAUTION"
        base["reason_codes"] = ["REDUCED_VISIBILITY"]
    elif scenario == "LOW_VISIBILITY":
        base["vision"]["visibility_score"] = 0.1
        base["vision"]["visibility_state"] = "LOW"
        base["risk_state"] = "DANGER"
        base["reason_codes"] = ["LOW_VISIBILITY"]
    elif scenario == "VEHICLE_MEDIUM":
        base["vision"]["objects"].append({
            "class": "vehicle",
            "confidence": 0.85,
            "bbox": [100, 100, 200, 200],
            "proximity": "MEDIUM"
        })
        base["risk_state"] = "CAUTION"
        base["reason_codes"] = ["MEDIUM_VEHICLE"]
    elif scenario == "VEHICLE_CLOSE":
        base["vision"]["objects"].append({
            "class": "vehicle",
            "confidence": 0.95,
            "bbox": [50, 50, 400, 400],
            "proximity": "CLOSE"
        })
        base["risk_state"] = "DANGER"
        base["reason_codes"] = ["CLOSE_VEHICLE"]
    elif scenario == "PERSON_MEDIUM":
        base["vision"]["objects"].append({
            "class": "person",
            "confidence": 0.75,
            "bbox": [150, 150, 200, 250],
            "proximity": "MEDIUM"
        })
        base["risk_state"] = "CAUTION"
        base["reason_codes"] = ["MEDIUM_PERSON"]
    elif scenario == "PERSON_CLOSE":
        base["vision"]["objects"].append({
            "class": "person",
            "confidence": 0.9,
            "bbox": [100, 100, 300, 500],
            "proximity": "CLOSE"
        })
        base["risk_state"] = "DANGER"
        base["reason_codes"] = ["CLOSE_PERSON"]
    elif scenario == "HIGH_RISK":
        base["vision"]["visibility_score"] = 0.4
        base["vision"]["visibility_state"] = "REDUCED"
        base["vision"]["objects"].append({
            "class": "vehicle",
            "confidence": 0.9,
            "bbox": [100, 100, 200, 200],
            "proximity": "MEDIUM"
        })
        base["risk_state"] = "DANGER"
        base["reason_codes"] = ["REDUCED_VISIBILITY", "MEDIUM_VEHICLE"]
    elif scenario == "HAUL_TRUCK_DUST_APPROACH":
        base["vision"]["visibility_score"] = 0.20
        base["vision"]["visibility_state"] = "LOW"
        base["vision"]["objects"].append({
            "class": "vehicle",
            "confidence": 0.94,
            "bbox": [60, 80, 450, 480],
            "proximity": "CLOSE"
        })
        base["risk_state"] = "DANGER"
        base["reason_codes"] = ["LOW_VISIBILITY", "CLOSE_VEHICLE"]
    elif scenario == "PERSONNEL_CROSSING_FOG":
        base["vision"]["visibility_score"] = 0.35
        base["vision"]["visibility_state"] = "REDUCED"
        base["vision"]["objects"].append({
            "class": "person",
            "confidence": 0.89,
            "bbox": [140, 160, 230, 310],
            "proximity": "MEDIUM"
        })
        base["risk_state"] = "CAUTION"
        base["reason_codes"] = ["REDUCED_VISIBILITY", "MEDIUM_PERSON"]
    elif scenario == "BLAST_ZONE_MULTIPLE_HAZARDS":
        base["vision"]["visibility_score"] = 0.12
        base["vision"]["visibility_state"] = "LOW"
        base["vision"]["objects"].extend([
            {
                "class": "vehicle",
                "confidence": 0.96,
                "bbox": [50, 50, 410, 420],
                "proximity": "CLOSE"
            },
            {
                "class": "person",
                "confidence": 0.91,
                "bbox": [180, 180, 240, 290],
                "proximity": "MEDIUM"
            }
        ])
        base["risk_state"] = "DANGER"
        base["reason_codes"] = ["LOW_VISIBILITY", "CLOSE_VEHICLE", "MEDIUM_PERSON"]
    else:
        raise ValueError(f"Unknown scenario {scenario}")
        
    return base

def get_realistic_telemetry_window(scenario: str = "NORMAL_PRODUCTION", count: int = 10) -> list:
    """
    Generates realistic, physically grounded mine equipment sensor telemetry windows
    for AI explainability testing and verification.
    """
    import numpy as np
    now = time.time()
    readings = []
    
    for i in range(count):
        t_offset = (count - 1 - i) * 1.0  # 1-second intervals
        ts = int((now - t_offset) * 1000)
        
        if scenario == "NORMAL_PRODUCTION":
            readings.append({
                "timestamp_ms": ts,
                "vib_rms": round(float(np.random.normal(0.11, 0.015)), 4),
                "temperature_c": round(float(np.random.normal(35.8, 0.5)), 2),
                "belt_speed_ms": round(float(np.random.normal(2.51, 0.05)), 3),
                "motor_current_a": round(float(np.random.normal(15.2, 0.3)), 2),
                "local_alert": 0,
                "relay_state": "CLOSED"
            })
        elif scenario == "THERMAL_CASCADE_WARNING":
            # Progressive thermal rise and vibration elevation
            temp_val = 58.0 + (i * 1.1) + float(np.random.normal(0, 0.2))  # Ends around 68°C
            vib_val = 1.1 + (i * 0.06) + float(np.random.normal(0, 0.02))  # Ends around 1.65g
            readings.append({
                "timestamp_ms": ts,
                "vib_rms": round(vib_val, 4),
                "temperature_c": round(temp_val, 2),
                "belt_speed_ms": 2.48,
                "motor_current_a": round(21.0 + (i * 0.25), 2),
                "local_alert": 0,
                "relay_state": "CLOSED"
            })
        elif scenario == "CRITICAL_BEARING_JAM":
            # Severe bearing degradation leading to slip and seizure
            temp_val = 70.0 + (i * 0.9)  # Ends at ~78°C (critical >75°C)
            vib_val = 2.0 + (i * 0.08)   # Ends at ~2.75g (critical >2.5g)
            speed_val = max(0.2, 2.5 - (i * 0.22)) # Drops to ~0.5 m/s
            curr_val = 22.0 + (i * 0.8)  # Spikes to ~29A (critical >28A)
            readings.append({
                "timestamp_ms": ts,
                "vib_rms": round(vib_val, 4),
                "temperature_c": round(temp_val, 2),
                "belt_speed_ms": round(speed_val, 3),
                "motor_current_a": round(curr_val, 2),
                "local_alert": 1 if i >= count - 2 else 0,
                "relay_state": "OPEN" if i >= count - 2 else "CLOSED"
            })
        elif scenario == "UNEXPECTED_MULTIVARIATE_ANOMALY":
            # Atypical correlation: normal temperature but severe current spike with abnormal vibration slope
            readings.append({
                "timestamp_ms": ts,
                "vib_rms": round(0.45 + (i * 0.08), 4),
                "temperature_c": 36.2,
                "belt_speed_ms": 2.15,
                "motor_current_a": round(15.0 + (i * 1.2), 2), # Rises rapidly to ~26A
                "local_alert": 0,
                "relay_state": "CLOSED"
            })
        else:
            raise ValueError(f"Unknown sensor telemetry scenario: {scenario}")
            
    return readings
