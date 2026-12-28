import time
from fastapi import APIRouter, HTTPException, status, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from app.db import get_db
from app.models.device import Device
from app.models.telemetry import TelemetryReading
from app.schemas.telemetry import TelemetryReadingSchema
from app.auth import get_current_user
from app.services.telemetry import ingest_telemetry_payload
from app.services.risk_engine import evaluate_cv_risk

router = APIRouter(prefix="/devices/{device_id}/telemetry", tags=["Telemetry"])

@router.post("", status_code=status.HTTP_201_CREATED)
def ingest_telemetry(device_id: str, payload: TelemetryReadingSchema, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    if payload.device_id != device_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Device ID mismatch")
        
    try:
        ingest_telemetry_payload(db, payload)
        db.commit()
    except ValueError as e:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Database error during telemetry ingestion")
        
    return {"message": "Telemetry ingested"}

@router.get("")
def get_telemetry_history(
    device_id: str, 
    from_ms: int = Query(default=None),
    to_ms: int = Query(default=None),
    limit: int = Query(default=500, le=10000),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
        
    query = db.query(TelemetryReading).filter(TelemetryReading.device_id == device_id)
    if from_ms:
        query = query.filter(TelemetryReading.timestamp_ms >= from_ms)
    if to_ms:
        query = query.filter(TelemetryReading.timestamp_ms <= to_ms)
        
    readings = query.order_by(TelemetryReading.timestamp_ms.desc()).limit(limit).all()
    
    data = []
    for r in readings:
        data.append({
            "timestamp_ms": r.timestamp_ms,
            "vibration_rms": r.vib_rms,
            "temperature": r.temperature_c,
            "belt_speed": r.belt_speed_ms,
            "motor_current": r.motor_current_a,
        })
        
    return {
        "device_id": device_id,
        "from_ms": from_ms or (readings[-1].timestamp_ms if readings else None),
        "to_ms": to_ms or (readings[0].timestamp_ms if readings else None),
        "count": len(data),
        "data": data
    }

@router.get("/latest")
def get_latest_telemetry(device_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
        
    r = db.query(TelemetryReading).filter(TelemetryReading.device_id == device_id).order_by(TelemetryReading.timestamp_ms.desc()).first()
    if not r:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No telemetry found")
        
    return {
        "device_id": r.device_id,
        "timestamp_ms": r.timestamp_ms,
        "vibration_rms": r.vib_rms,
        "temperature": r.temperature_c,
        "belt_speed": r.belt_speed_ms,
        "motor_current": r.motor_current_a
    }

# ==========================================
# MineGuard AI (SIH26007) CV Endpoints (P6C & P6D)
# ==========================================
from app.schemas.telemetry import CVTelemetrySchema
from app.models.telemetry import CVTelemetryReading
from app.services.telemetry import ingest_cv_telemetry_payload

@router.post("/cv-telemetry", status_code=status.HTTP_202_ACCEPTED)
def ingest_cv_telemetry(device_id: str, payload: CVTelemetrySchema, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    if payload.device_id != device_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Device ID mismatch")
        
    try:
        new_reading = ingest_cv_telemetry_payload(db, payload)
        db.commit()
        db.refresh(new_reading)
    except ValueError as e:
        db.rollback()
        if "out of order" in str(e):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
        elif "must not emit SAFE" in str(e):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
        else:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except IntegrityError as e:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Database constraint violated: Sequence number must be unique per device")
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Database error during CV telemetry ingestion: {str(e)}")

    return {
        "message": "CV telemetry persisted",
        "persisted_id": new_reading.id,
        "processed_status": payload.pipeline_status
    }


