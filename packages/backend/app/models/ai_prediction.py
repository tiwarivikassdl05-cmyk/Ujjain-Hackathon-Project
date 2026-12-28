from sqlalchemy import Column, Integer, String, Float, ForeignKey, Index
from app.db import Base

class AIPrediction(Base):
    __tablename__ = "ai_predictions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    device_id = Column(String, ForeignKey("devices.device_id"), nullable=False, index=True)
    computed_at = Column(Float, nullable=False, index=True)
    health_score = Column(Float, nullable=True)
    anomaly_score = Column(Float, nullable=True)
    joint_risk_index = Column(Float, nullable=True)
    predicted_failure_at = Column(Float, nullable=True)
    risk_level = Column(String, nullable=True)  # LOW / MEDIUM / HIGH / CRITICAL
    model_version = Column(String, nullable=True)
    feature_snapshot = Column(String, nullable=True)  # JSON string

    __table_args__ = (
        Index("idx_predictions_device", "device_id", "computed_at"),
    )
