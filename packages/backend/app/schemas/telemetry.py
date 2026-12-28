from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

class VibrationData(BaseModel):
    accel_x: float
    accel_y: float
    accel_z: float
    rms: float
    unit: str = "g"

class TemperatureData(BaseModel):
    value: float
    unit: str = "C"

class BeltSpeedData(BaseModel):
    value: float
    unit: str = "m/s"

class MotorCurrentData(BaseModel):
    value: float
    unit: str = "A"

class ExtraSensorData(BaseModel):
    name: str
    value: float
    unit: str

class SensorsPayload(BaseModel):
    vibration: VibrationData
    temperature: TemperatureData
    belt_speed: BeltSpeedData
    motor_current: MotorCurrentData
    extra: List[ExtraSensorData] = Field(default_factory=list)

class LocalAlertData(BaseModel):
    active: bool = False
    reason: Optional[str] = None

class TelemetryReadingSchema(BaseModel):
    schema_version: str = "1.0"
    device_id: str
    timestamp_ms: int
    sequence_no: int
    sensors: SensorsPayload
    local_alert: LocalAlertData = Field(default_factory=LocalAlertData)
    relay_state: str = "CLOSED"
    wifi_rssi: int
    free_heap_bytes: int

class HeartbeatSchema(BaseModel):
    device_id: str
    timestamp_ms: int
    state: Optional[str] = None

class StatusSchema(BaseModel):
    schema_version: str
    device_id: str
    timestamp_ms: int
    firmware_version: Optional[str] = None
    state: Optional[str] = None
    uptime_seconds: Optional[int] = None
    sensors_present: Optional[list] = None
    sensors_ok: Optional[bool] = None
    sensors_fault_detail: Optional[str] = None

# ==========================================
# MineGuard AI (SIH26007) CV Schemas (P6B)
# ==========================================
from enum import Enum
from pydantic import validator, constr

class VisibilityState(str, Enum):
    CLEAR = "CLEAR"
    REDUCED = "REDUCED"
    LOW = "LOW"

class Proximity(str, Enum):
    FAR = "FAR"
    MEDIUM = "MEDIUM"
    CLOSE = "CLOSE"

class RiskState(str, Enum):
    SAFE = "SAFE"
    CAUTION = "CAUTION"
    DANGER = "DANGER"

class PipelineStatus(str, Enum):
    HEALTHY = "HEALTHY"
    DEGRADED = "DEGRADED"
    OFFLINE = "OFFLINE"
    LIVE = "LIVE"
    SIMULATED = "SIMULATED"
    
class CVObjectClass(str, Enum):
    VEHICLE = "vehicle"
    PERSON = "person"

class CVObject(BaseModel):
    class_name: CVObjectClass = Field(alias="class")
    confidence: float = Field(ge=0.0, le=1.0)
    bbox: List[int]
    proximity: Proximity

    @validator("bbox")
    def check_bbox(cls, v):
        if len(v) != 4:
            raise ValueError("bbox must contain exactly 4 integers")
        x1, y1, x2, y2 = v
        if x2 < x1 or y2 < y1:
            raise ValueError("Invalid bounding box geometry: x2 < x1 or y2 < y1")
        return v

class CVVisionData(BaseModel):
    visibility_score: float = Field(ge=0.0, le=1.0)
    visibility_state: VisibilityState
    objects: List[CVObject] = Field(default_factory=list)

class CVTelemetrySchema(BaseModel):
    schema_version: str = Field(default="2.0", pattern="^2.0$")
    device_id: constr(min_length=1)
    timestamp_ms: int = Field(ge=0)
    sequence_no: int = Field(gt=0)
    pipeline_status: PipelineStatus
    error_detail: Optional[str] = None
    vision: Optional[CVVisionData] = None
    risk_state: RiskState
    reason_codes: List[constr(min_length=1)] = Field(default_factory=list)
