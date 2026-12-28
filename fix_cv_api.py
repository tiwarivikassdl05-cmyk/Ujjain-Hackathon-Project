import re

with open("packages/backend/app/api/v1/telemetry.py", "r") as f:
    content = f.read()

# Replace the whole endpoint for cv-telemetry with the simpler service-backed one
new_api = """# ==========================================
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

@router.get("/cv/latest")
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
"""

prefix = content.split('# ==========================================')[0]
with open("packages/backend/app/api/v1/telemetry.py", "w") as f:
    f.write(prefix + new_api)
