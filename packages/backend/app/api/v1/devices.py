from app.models.telemetry import CVTelemetryReading
import time
from fastapi import APIRouter, HTTPException, status, Depends
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError
from app.db import get_db
from app.models.device import Device
from app.schemas.device import DeviceRead, DeviceCreate, DeviceConfigUpdate, DeviceConfig, DeviceList
from app.auth import get_current_user, require_admin

router = APIRouter(prefix="/devices", tags=["Devices"])

def _to_device_read(db_device: Device) -> DeviceRead:
    config = DeviceConfig(
        telemetry_interval_ms=db_device.cfg_telemetry_interval_ms,
        vibration_threshold_rms=db_device.cfg_vibration_warn_rms,
        temperature_threshold_c=db_device.cfg_temperature_warn_c,
        speed_min_ms=db_device.cfg_speed_min_ms,
        speed_max_ms=db_device.cfg_speed_max_ms,
        current_threshold_a=db_device.cfg_current_warn_a,
    )
    return DeviceRead(
        device_id=db_device.device_id,
        name=db_device.name,
        location=db_device.location,
        state=db_device.state,
        last_seen_ms=int(db_device.last_seen_at * 1000) if db_device.last_seen_at else None,
        firmware_version=db_device.firmware_version,
        health_score=db_device.health_score,
        online=bool(db_device.online),
        config=config,
    )

@router.get("", response_model=DeviceList)
def list_devices(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    db_devices = db.query(Device).all()
    devices = [_to_device_read(d) for d in db_devices]
    return DeviceList(devices=devices, total=len(devices))

@router.get("/{device_id}", response_model=DeviceRead)
def get_device(device_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
    return _to_device_read(db_device)

@router.post("", status_code=status.HTTP_201_CREATED)
def register_device(device_in: DeviceCreate, db: Session = Depends(get_db), current_user: dict = Depends(require_admin)):
    db_device = db.query(Device).filter(Device.device_id == device_in.device_id).first()
    if db_device:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Device already registered")
    
    new_device = Device(
        device_id=device_in.device_id,
        name=device_in.name,
        location=device_in.location,
        registered_at=time.time()
    )
    db.add(new_device)
    try:
        db.commit()
        db.refresh(new_device)
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Database error during registration")
        
    return {"device_id": new_device.device_id, "message": "Device registered"}

@router.patch("/{device_id}/config")
def update_device_config(device_id: str, config_in: DeviceConfigUpdate, db: Session = Depends(get_db), current_user: dict = Depends(require_admin)):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
    
    if config_in.telemetry_interval_ms is not None:
        db_device.cfg_telemetry_interval_ms = config_in.telemetry_interval_ms
    if config_in.vibration_threshold_rms is not None:
        db_device.cfg_vibration_warn_rms = config_in.vibration_threshold_rms
    if config_in.temperature_threshold_c is not None:
        db_device.cfg_temperature_warn_c = config_in.temperature_threshold_c
    if config_in.speed_min_ms is not None:
        db_device.cfg_speed_min_ms = config_in.speed_min_ms
    if config_in.speed_max_ms is not None:
        db_device.cfg_speed_max_ms = config_in.speed_max_ms
    if config_in.current_threshold_a is not None:
        db_device.cfg_current_warn_a = config_in.current_threshold_a
        
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Database error during config update")
        
    return {"message": "Config update sent", "command_id": f"cmd_mock_{int(time.time())}"}

@router.delete("/{device_id}")
def deregister_device(device_id: str, db: Session = Depends(get_db), current_user: dict = Depends(require_admin)):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
    
    db.delete(db_device)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Database error during deregistration")
        
    return {"message": "Device deregistered"}

@router.get("/{device_id}/cv/latest")
def get_latest_cv_telemetry(device_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
        
    r = db.query(CVTelemetryReading).filter(CVTelemetryReading.device_id == device_id).order_by(CVTelemetryReading.sequence_no.desc()).first()
    if not r:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No CV telemetry found")
        
    return {
        "device_id": r.device_id,
        "timestamp_ms": r.timestamp_ms,
        "sequence_no": r.sequence_no,
        "pipeline_status": r.pipeline_status,
        "visibility_score": r.visibility_score,
        "visibility_state": r.visibility_state,
        "risk_state": r.risk_state,
        "reason_codes": r.reason_codes,
        "objects": r.objects_json
    }
