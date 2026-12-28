from sqlalchemy import Column, UniqueConstraint, Integer, String, Float, ForeignKey, Index
from app.db import Base

class TelemetryReading(Base):
    __tablename__ = "telemetry_readings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    device_id = Column(String, ForeignKey("devices.device_id"), nullable=False, index=True)
    timestamp_ms = Column(Integer, nullable=False, index=True)
    ingested_at = Column(Float, nullable=False)
    sequence_no = Column(Integer, nullable=True)

    # Vibration
    vib_accel_x = Column(Float, nullable=True)
    vib_accel_y = Column(Float, nullable=True)
    vib_accel_z = Column(Float, nullable=True)
    vib_rms = Column(Float, nullable=True)

    # Temperature
    temperature_c = Column(Float, nullable=True)

    # Belt speed
    belt_speed_ms = Column(Float, nullable=True)

    # Motor current
    motor_current_a = Column(Float, nullable=True)

    # Diagnostics
    local_alert = Column(Integer, nullable=False, default=0)
    relay_state = Column(String, nullable=True)
    wifi_rssi = Column(Integer, nullable=True)
    free_heap_bytes = Column(Integer, nullable=True)

    __table_args__ = (
        Index("idx_telemetry_device_ts", "device_id", "timestamp_ms"),
    )

from sqlalchemy import JSON

class CVTelemetryReading(Base):
    __tablename__ = "cv_telemetry_readings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    device_id = Column(String, ForeignKey("devices.device_id"), nullable=False, index=True)
    timestamp_ms = Column(Integer, nullable=False, index=True)
    ingested_at = Column(Float, nullable=False)
    sequence_no = Column(Integer, nullable=False)
    
    schema_version = Column(String, nullable=False)
    pipeline_status = Column(String, nullable=False)
    
    visibility_score = Column(Float, nullable=True)
    visibility_state = Column(String, nullable=True)
    
    risk_state = Column(String, nullable=False)
    reason_codes = Column(JSON, nullable=True)
    objects_json = Column(JSON, nullable=True)
    
    error_detail = Column(String, nullable=True)

    __table_args__ = (
        Index("idx_cv_telemetry_device_ts", "device_id", "timestamp_ms"),
        Index("idx_cv_telemetry_device_seq", "device_id", "sequence_no"),
        Index("uix_cv_telemetry_device_seq", "device_id", "sequence_no", unique=True),
    )
