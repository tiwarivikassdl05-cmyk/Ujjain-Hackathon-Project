from typing import Optional, Dict, Any
from pydantic import BaseModel

class WSTelemetryEvent(BaseModel):
    event: str = "TELEMETRY"
    device_id: str
    timestamp_ms: int
    data: Dict[str, Any]

class WSAlertEvent(BaseModel):
    event: str = "ALERT"
    alert_id: str
    device_id: str
    severity: str
    type: str
    message: str

class WSStateEvent(BaseModel):
    event: str = "DEVICE_STATE"
    device_id: str
    old_state: str
    new_state: str
