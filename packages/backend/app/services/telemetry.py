import time
import logging
from sqlalchemy.orm import Session
from app.models.device import Device
from app.models.telemetry import TelemetryReading
from app.schemas.telemetry import TelemetryReadingSchema
from app.services.risk_engine import evaluate_device_risk

logger = logging.getLogger("Telemetry")

def ingest_telemetry_payload(db: Session, payload: TelemetryReadingSchema) -> None:
    db_device = db.query(Device).filter(Device.device_id == payload.device_id).first()
    if not db_device:
        raise ValueError(f"Device not found: {payload.device_id}")

    reading = TelemetryReading(
        device_id=payload.device_id,
        timestamp_ms=payload.timestamp_ms,
        ingested_at=time.time(),
        sequence_no=payload.sequence_no,
        vib_accel_x=payload.sensors.vibration.accel_x,
        vib_accel_y=payload.sensors.vibration.accel_y,
        vib_accel_z=payload.sensors.vibration.accel_z,
        vib_rms=payload.sensors.vibration.rms,
        temperature_c=payload.sensors.temperature.value,
        belt_speed_ms=payload.sensors.belt_speed.value,
        motor_current_a=payload.sensors.motor_current.value,
        local_alert=1 if payload.local_alert.active else 0,
        relay_state=payload.relay_state,
        wifi_rssi=payload.wifi_rssi,
        free_heap_bytes=payload.free_heap_bytes,
    )
    db.add(reading)
    
    db_device.last_seen_at = time.time()
    db_device.online = 1
    db_device.state = "RUNNING" if payload.relay_state == "CLOSED" else "SHUTDOWN"
    
    db.flush() 
    
    try:
        evaluate_device_risk(db, payload.device_id)
    except Exception as e:
        logger.error(f"AI pipeline failed during telemetry ingestion for {payload.device_id}: {e}")
        # We do not re-raise. The primary purpose (telemetry ingestion) must succeed.

from app.models.telemetry import CVTelemetryReading
from app.schemas.telemetry import CVTelemetrySchema
from sqlalchemy.exc import IntegrityError
from app.services.risk_engine import evaluate_cv_risk

def ingest_cv_telemetry_payload(db: Session, payload: CVTelemetrySchema) -> CVTelemetryReading:
    if payload.pipeline_status in ["DEGRADED", "OFFLINE"] and payload.risk_state == "SAFE":
        raise ValueError("Failed pipeline must not emit SAFE risk_state")

    last_reading = db.query(CVTelemetryReading).filter(
        CVTelemetryReading.device_id == payload.device_id
    ).order_by(CVTelemetryReading.sequence_no.desc()).first()

    if last_reading and payload.sequence_no <= last_reading.sequence_no:
        raise ValueError("Sequence number out of order or duplicate")

    db_device = db.query(Device).filter(Device.device_id == payload.device_id).first()
    if not db_device:
        raise ValueError(f"Device not found: {payload.device_id}")

    new_reading = CVTelemetryReading(
        device_id=payload.device_id,
        timestamp_ms=payload.timestamp_ms,
        ingested_at=time.time(),
        sequence_no=payload.sequence_no,
        schema_version=payload.schema_version,
        pipeline_status=payload.pipeline_status,
        visibility_score=payload.vision.visibility_score if payload.vision else None,
        visibility_state=payload.vision.visibility_state if payload.vision else None,
        risk_state=payload.risk_state,
        reason_codes=payload.reason_codes,
        objects_json=[obj.model_dump(by_alias=True) if hasattr(obj, 'model_dump') else obj.dict(by_alias=True) for obj in payload.vision.objects] if payload.vision else [],
        error_detail=payload.error_detail
    )
    db.add(new_reading)
    
    db_device.last_seen_at = time.time()
    db_device.online = 1
    db_device.state = "RUNNING" if payload.pipeline_status in ("HEALTHY", "LIVE", "SIMULATED") else "ERROR"
    
    db.flush()
    
    try:
        pass  # alerts and hardware commands are owned by services/safety_loop.py
    except Exception as e:
        logger.error(f"CV AI alert pipeline failed during telemetry ingestion for {payload.device_id}: {e}")
        
    return new_reading
