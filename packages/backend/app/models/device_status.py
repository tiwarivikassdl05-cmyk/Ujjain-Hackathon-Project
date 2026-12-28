from sqlalchemy import Column, Integer, String, Float, ForeignKey, Index
from app.db import Base

class DeviceStatusHistory(Base):
    __tablename__ = "device_status_history"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    device_id = Column(String, ForeignKey("devices.device_id"), nullable=False, index=True)
    old_state = Column(String, nullable=True)
    new_state = Column(String, nullable=False)
    reason = Column(String, nullable=True)
    firmware_ver = Column(String, nullable=True)
    recorded_at = Column(Float, nullable=False, index=True)

    __table_args__ = (
        Index("idx_status_device", "device_id", "recorded_at"),
    )
