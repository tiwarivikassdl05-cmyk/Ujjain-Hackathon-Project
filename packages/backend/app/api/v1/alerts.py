import time
import json
from typing import Optional
from fastapi import APIRouter, HTTPException, status, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError
from pydantic import BaseModel
from app.db import get_db
from app.models.alert import Alert
from app.auth import get_current_user

router = APIRouter(prefix="/alerts", tags=["Alerts"])

class AlertAckRequest(BaseModel):
    note: str

@router.get("")
def list_alerts(
    device_id: Optional[str] = None,
    severity: Optional[str] = None,
    status_: Optional[str] = Query(None, alias="status"),
    from_ms: Optional[int] = None,
    limit: int = Query(100, le=1000),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    query = db.query(Alert)
    
    if device_id:
        query = query.filter(Alert.device_id == device_id)
    if severity:
        query = query.filter(Alert.severity == severity)
    if status_:
        query = query.filter(Alert.status == status_)
    if from_ms:
        query = query.filter(Alert.created_at >= (from_ms / 1000.0))
        
    db_alerts = query.order_by(Alert.created_at.desc()).limit(limit).all()
    
    out = []
    for a in db_alerts:
        evidence = None
        if a.sensor_snapshot:
            try:
                evidence = json.loads(a.sensor_snapshot)
            except Exception:
                evidence = {"raw": a.sensor_snapshot}

        out.append({
            "alert_id": a.alert_id,
            "device_id": a.device_id,
            "severity": a.severity,
            "type": a.type,
            "message": a.message,
            "status": a.status,
            "created_at_ms": int(a.created_at * 1000),
            "acknowledged_at_ms": int(a.acknowledged_at * 1000) if a.acknowledged_at else None,
            "acknowledged_by": a.acknowledged_by,
            "acknowledged_note": a.acknowledged_note,
            "evidence": evidence
        })
        
    return {"alerts": out, "total": len(out)}

@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: str, payload: AlertAckRequest, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    db_alert = db.query(Alert).filter(Alert.alert_id == alert_id).first()
    if not db_alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
        
    if db_alert.status != "ACTIVE":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Cannot acknowledge alert in state {db_alert.status}")
        
    db_alert.status = "ACKNOWLEDGED"
    db_alert.acknowledged_at = time.time()
    db_alert.acknowledged_note = payload.note
    db_alert.acknowledged_by = current_user.get("user_id")
    
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Database error during alert acknowledge")
        
    return {"alert_id": db_alert.alert_id, "status": db_alert.status}

@router.post("/{alert_id}/resolve")
def resolve_alert(alert_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    db_alert = db.query(Alert).filter(Alert.alert_id == alert_id).first()
    if not db_alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
        
    if db_alert.status == "RESOLVED":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Alert already resolved")
        
    db_alert.status = "RESOLVED"
    db_alert.resolved_at = time.time()
    
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Database error during alert resolve")
        
    return {"alert_id": db_alert.alert_id, "status": db_alert.status}
