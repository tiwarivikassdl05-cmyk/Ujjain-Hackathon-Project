from typing import Optional, List
from pydantic import BaseModel

class DeviceBase(BaseModel):
    device_id: str
    name: str
    location: Optional[str] = None

class DeviceCreate(DeviceBase):
    pass

class DeviceConfig(BaseModel):
    telemetry_interval_ms: int = 1000
    vibration_threshold_rms: float = 2.5
    temperature_threshold_c: float = 75.0
    speed_min_ms: float = 0.5
    speed_max_ms: float = 5.0
    current_threshold_a: float = 28.0

class DeviceConfigUpdate(BaseModel):
    telemetry_interval_ms: Optional[int] = None
    vibration_threshold_rms: Optional[float] = None
    temperature_threshold_c: Optional[float] = None
    speed_min_ms: Optional[float] = None
    speed_max_ms: Optional[float] = None
    current_threshold_a: Optional[float] = None

class DeviceRead(BaseModel):
    device_id: str
    name: str
    location: Optional[str] = None
    state: str = "OFFLINE"
    last_seen_ms: Optional[int] = None
    firmware_version: Optional[str] = None
    health_score: Optional[float] = None
    online: bool = False
    config: Optional[DeviceConfig] = None

class DeviceList(BaseModel):
    devices: List[DeviceRead]
    total: int
