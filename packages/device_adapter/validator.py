"""
Device Adapter Telemetry Validator
Validates incoming MQTT JSON payloads against CONTRACT Zone B §B.3.
"""
from typing import Dict, Any, Tuple


def validate_telemetry_message(payload: Dict[str, Any]) -> Tuple[bool, str]:
    """
    Validates required fields in the telemetry payload.
    Returns (is_valid, error_reason).
    """
    if not isinstance(payload, dict):
        return False, "Payload must be a JSON object"

    required_top = ["schema_version", "device_id", "timestamp_ms", "sequence_no", "sensors", "relay_state", "wifi_rssi", "free_heap_bytes"]
    for field in required_top:
        if field not in payload:
            return False, f"Missing required top-level field: {field}"

    sensors = payload.get("sensors")
    if not isinstance(sensors, dict):
        return False, "Missing or invalid 'sensors' object"

    required_sensors = ["vibration", "temperature", "belt_speed", "motor_current"]
    for s in required_sensors:
        if s not in sensors:
            return False, f"Missing required sensor measurement: {s}"

    vib = sensors.get("vibration")
    if not isinstance(vib, dict) or "rms" not in vib:
        return False, "Invalid vibration sensor object or missing 'rms'"

    return True, "valid"
