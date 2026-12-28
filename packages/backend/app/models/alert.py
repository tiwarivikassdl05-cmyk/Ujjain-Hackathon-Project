from sqlalchemy import Column, Integer, String, Float, ForeignKey, Index
from app.db import Base

class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    alert_id = Column(String, unique=True, nullable=False, index=True)
    device_id = Column(String, ForeignKey("devices.device_id"), nullable=False, index=True)
    severity = Column(String, nullable=False, index=True)  # WARNING / CRITICAL / SHUTDOWN
    type = Column(String, nullable=False)                  # VIBRATION_WARN, etc.
    message = Column(String, nullable=False)
    sensor_snapshot = Column(String, nullable=True)        # JSON string
    status = Column(String, nullable=False, default="ACTIVE", index=True)  # ACTIVE / ACKNOWLEDGED / RESOLVED
    created_at = Column(Float, nullable=False, index=True)
    acknowledged_at = Column(Float, nullable=True)
    acknowledged_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    acknowledged_note = Column(String, nullable=True)
    resolved_at = Column(Float, nullable=True)

    __table_args__ = (
        Index("idx_alerts_device_status", "device_id", "status"),
        Index("idx_alerts_severity_status", "severity", "status"),
    )
