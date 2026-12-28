import re

with open('packages/backend/app/schemas/telemetry.py', 'r') as f:
    content = f.read()

# Split before the CV part
prefix = content.split('# ==========================================')[0]

new_cv_part = """# ==========================================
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
"""

with open('packages/backend/app/schemas/telemetry.py', 'w') as f:
    f.write(prefix + new_cv_part)
