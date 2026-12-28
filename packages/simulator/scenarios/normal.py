import time
from typing import Dict, Any

def get_normal_telemetry(device_id: str = "ESP_SIM001", sequence_no: int = 1) -> Dict[str, Any]:
    """
    Produces one valid hardcoded NORMAL telemetry reading exactly matching
    HARDWARE_SOFTWARE_CONTRACT.md Zone B §B.3 schema.
    """
    return {
        "schema_version": "1.0",
        "device_id": device_id,
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": sequence_no,
        "sensors": {
            "vibration": {
                "accel_x": 0.12,
                "accel_y": -0.03,
                "accel_z": 9.81,
                "rms": 0.13,
                "unit": "g"
            },
            "temperature": {
                "value": 38.5,
                "unit": "C"
            },
            "belt_speed": {
                "value": 2.35,
                "unit": "m/s"
            },
            "motor_current": {
                "value": 14.2,
                "unit": "A"
            },
            "extra": []
        },
        "local_alert": {
            "active": False,
            "reason": None
        },
        "relay_state": "CLOSED",
        "wifi_rssi": -67,
        "free_heap_bytes": 28432
    }
