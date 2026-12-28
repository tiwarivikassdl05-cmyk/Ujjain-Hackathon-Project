from typing import Optional, List, Dict, Any
from pydantic import BaseModel

class AlertRead(BaseModel):
    alert_id: str
    device_id: str
    severity: str
    type: str
    message: str
    status: str = "ACTIVE"
    created_at_ms: int
    acknowledged_at_ms: Optional[int] = None
    acknowledged_by: Optional[int] = None
    sensor_snapshot: Optional[Dict[str, Any]] = None

class AlertList(BaseModel):
    alerts: List[AlertRead]
    total: int

class AcknowledgeRequest(BaseModel):
    note: Optional[str] = None

class ResolveRequest(BaseModel):
    note: Optional[str] = None
