from sqlalchemy import Column, Integer, String, Float, ForeignKey, Index
from app.db import Base

class AnomalyEvent(Base):
    __tablename__ = "anomaly_events"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    device_id = Column(String, ForeignKey("devices.device_id"), nullable=False, index=True)
    detected_at = Column(Float, nullable=False, index=True)
    anomaly_score = Column(Float, nullable=False)
    sensor_values = Column(String, nullable=True)  # JSON string
    pattern_type = Column(String, nullable=True)
    alert_id = Column(String, ForeignKey("alerts.alert_id"), nullable=True)

    __table_args__ = (
        Index("idx_anomaly_device", "device_id", "detected_at"),
    )
