import time
import json
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session
from app.db import get_db
from app.models.device import Device
from app.auth import get_current_user, require_admin
from app.config import settings
from app.services.safety import safety
from app.services.safety_loop import mqtt_auth

router = APIRouter(prefix="/devices/{device_id}/commands", tags=["Commands"])

class EStopRequest(BaseModel):
    reason: Optional[str] = "System initiated"

@router.post("/emergency_stop")
def emergency_stop(device_id: str, req: EStopRequest, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
        
    command_id = f"cmd_{int(time.time()*1000)}"
    payload = {
        "schema_version": "1.0",
        "command": "EMERGENCY_STOP",
        "issued_by": current_user.get("sub", "unknown"),
        "reason": req.reason,
        "timestamp_ms": int(time.time() * 1000),
        "command_id": command_id
    }
    
    try:
        import paho.mqtt.publish as publish
        safety.estop = True
        if not settings.demo_mode:
            publish.single(f"mineguard/{device_id}/cmd/stop", payload=json.dumps({"active": True}), hostname=settings.mqtt_host, port=settings.mqtt_port, qos=1, retain=True, auth=mqtt_auth())
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Failed to deliver command to MQTT broker")

    return {
        "command_id": command_id,
        "device_id": device_id,
        "command": "EMERGENCY_STOP",
        "issued_at_ms": payload["timestamp_ms"],
        "status": "SENT"
    }

@router.post("/resume")
def resume_device(device_id: str, db: Session = Depends(get_db), current_user: dict = Depends(require_admin)):
    db_device = db.query(Device).filter(Device.device_id == device_id).first()
    if not db_device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
        
    command_id = f"cmd_{int(time.time()*1000)}"
    payload = {
        "schema_version": "1.0",
        "command": "RESUME",
        "issued_by": current_user.get("sub", "unknown"),
        "timestamp_ms": int(time.time() * 1000),
        "command_id": command_id
    }
    
    try:
        import paho.mqtt.publish as publish
        if not settings.demo_mode:
            publish.single(f"mineguard/{device_id}/cmd/stop", payload=json.dumps({"active": False}), hostname=settings.mqtt_host, port=settings.mqtt_port, qos=1, retain=True, auth=mqtt_auth())
        safety.estop = False
    except Exception:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Failed to deliver command to MQTT broker")
        
    return {
        "command_id": command_id, 
        "command": "RESUME", 
        "status": "SENT"
    }
