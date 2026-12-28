from sqlalchemy import Column, Integer, String, Float, ForeignKey, Index
from app.db import Base

class Command(Base):
    __tablename__ = "commands"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    command_id = Column(String, unique=True, nullable=False, index=True)
    device_id = Column(String, ForeignKey("devices.device_id"), nullable=False, index=True)
    command = Column(String, nullable=False)  # EMERGENCY_STOP / CONFIG_UPDATE / RESUME
    issued_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reason = Column(String, nullable=True)
    payload = Column(String, nullable=True)   # JSON string
    status = Column(String, nullable=False, default="SENT")  # SENT / DELIVERED / FAILED
    issued_at = Column(Float, nullable=False, index=True)
    delivered_at = Column(Float, nullable=True)

    __table_args__ = (
        Index("idx_commands_device", "device_id", "issued_at"),
    )
