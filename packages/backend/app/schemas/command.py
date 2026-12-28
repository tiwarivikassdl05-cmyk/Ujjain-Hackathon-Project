from typing import Optional, Dict, Any
from pydantic import BaseModel

class CommandCreate(BaseModel):
    command: str
    reason: Optional[str] = None
    payload: Optional[Dict[str, Any]] = None

class CommandRead(BaseModel):
    command_id: str
    device_id: str
    command: str
    issued_at_ms: int
    status: str
    reason: Optional[str] = None

class EmergencyStopRequest(BaseModel):
    reason: Optional[str] = "Operator initiated emergency stop"
