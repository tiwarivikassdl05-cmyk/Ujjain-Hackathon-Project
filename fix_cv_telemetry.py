with open("packages/backend/app/api/v1/telemetry.py", "r") as f:
    content = f.read()

# Add import
if "evaluate_cv_risk" not in content:
    content = content.replace("from app.services.telemetry import ingest_telemetry_payload",
                              "from app.services.telemetry import ingest_telemetry_payload\nfrom app.services.risk_engine import evaluate_cv_risk")

# Hook up evaluate_cv_risk
new_reading_code = """        db.add(new_reading)
        db.commit()
        db.refresh(new_reading)
        
        # Alert Integration
        evaluate_cv_risk(db, device_id, new_reading)
        db.commit()
"""
content = content.replace("        db.add(new_reading)\n        db.commit()\n        db.refresh(new_reading)", new_reading_code)

# Add GET /cv/latest
new_endpoint = """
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

if "/cv/latest" not in content:
    content += new_endpoint

with open("packages/backend/app/api/v1/telemetry.py", "w") as f:
    f.write(content)
