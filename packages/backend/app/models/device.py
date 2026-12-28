from sqlalchemy import Column, Integer, String, Float
from app.db import Base

class Device(Base):
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    device_id = Column(String, unique=True, nullable=False, index=True)
    name = Column(String, nullable=False)
    location = Column(String, nullable=True)
    state = Column(String, nullable=False, default="OFFLINE", index=True)
    firmware_version = Column(String, nullable=True)
    last_seen_at = Column(Float, nullable=True)
    online = Column(Integer, nullable=False, default=0)
    health_score = Column(Float, nullable=True)
    registered_at = Column(Float, nullable=False)

    # Embedded configuration
    cfg_telemetry_interval_ms = Column(Integer, nullable=False, default=1000)
    cfg_vibration_warn_rms = Column(Float, nullable=False, default=1.5)
    cfg_vibration_crit_rms = Column(Float, nullable=False, default=2.5)
    cfg_temperature_warn_c = Column(Float, nullable=False, default=65.0)
    cfg_temperature_crit_c = Column(Float, nullable=False, default=75.0)
    cfg_speed_min_ms = Column(Float, nullable=False, default=0.5)
    cfg_speed_max_ms = Column(Float, nullable=False, default=5.0)
    cfg_current_warn_a = Column(Float, nullable=False, default=22.0)
    cfg_current_crit_a = Column(Float, nullable=False, default=28.0)
