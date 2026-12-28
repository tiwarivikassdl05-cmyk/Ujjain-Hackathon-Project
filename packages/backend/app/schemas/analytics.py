from typing import Optional, List, Dict, Any
from pydantic import BaseModel

class ContributingFactor(BaseModel):
    feature: str
    contribution: float

class HealthResponse(BaseModel):
    device_id: str
    computed_at_ms: int
    health_score: float
    anomaly_score: float
    joint_risk_index: float
    predicted_failure_hours: Optional[float] = None
    risk_level: str
    contributing_factors: List[ContributingFactor] = []

class PredictionPoint(BaseModel):
    timestamp_ms: int
    vibration_rms_predicted: float
    temperature_predicted: float
    confidence: float

class PredictionResponse(BaseModel):
    device_id: str
    horizon_hrs: int
    predictions: List[PredictionPoint]

class EvidenceBundle(BaseModel):
    alert_id: str
    device_id: str
    severity: str
    type: str
    state_transition: str
    message: str
    timestamp_ms: int
    sensor_evidence: Dict[str, Any]
    ai_evidence: Dict[str, Any]
    device_state: Dict[str, Any]
    action_taken: str
    operator_options: List[str]
