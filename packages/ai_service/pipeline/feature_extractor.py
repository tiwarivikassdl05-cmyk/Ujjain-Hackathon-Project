from typing import Dict, Any, List
import numpy as np

def extract_features(telemetry_window: List[Dict[str, Any]]) -> Dict[str, float]:
    if not telemetry_window:
        return {}

    latest = telemetry_window[-1]
    
    vib_rms = latest.get("vib_rms", 0.0) or 0.0
    temp_c = latest.get("temperature_c", 0.0) or 0.0
    belt_speed = latest.get("belt_speed_ms", 0.0) or 0.0
    motor_current = latest.get("motor_current_a", 0.0) or 0.0

    if len(telemetry_window) > 1:
        vib_list = [r.get("vib_rms", 0.0) or 0.0 for r in telemetry_window]
        temp_list = [r.get("temperature_c", 0.0) or 0.0 for r in telemetry_window]
        speed_list = [r.get("belt_speed_ms", 0.0) or 0.0 for r in telemetry_window]
        current_list = [r.get("motor_current_a", 0.0) or 0.0 for r in telemetry_window]

        # Use np.nan_to_num to avoid polyfit blowing up if None/NaN leaked in
        vib_list = np.nan_to_num(vib_list)
        temp_list = np.nan_to_num(temp_list)
        speed_list = np.nan_to_num(speed_list)
        current_list = np.nan_to_num(current_list)

        x = np.arange(len(vib_list))
        vib_slope = float(np.polyfit(x, vib_list, 1)[0]) if len(x) > 1 else 0.0
        temp_slope = float(np.polyfit(x, temp_list, 1)[0]) if len(x) > 1 else 0.0

        speed_mean = np.mean(speed_list)
        speed_dev = belt_speed - speed_mean

        current_mean = np.mean(current_list)
        current_spike = motor_current - current_mean
    else:
        vib_slope = 0.0
        temp_slope = 0.0
        speed_dev = 0.0
        current_spike = 0.0

    return {
        "vibration_rms": float(vib_rms),
        "temperature_c": float(temp_c),
        "belt_speed_ms": float(belt_speed),
        "motor_current_a": float(motor_current),
        "vibration_trend": float(vib_slope),
        "temperature_trend": float(temp_slope),
        "speed_deviation": float(speed_dev),
        "current_spike": float(current_spike)
    }
