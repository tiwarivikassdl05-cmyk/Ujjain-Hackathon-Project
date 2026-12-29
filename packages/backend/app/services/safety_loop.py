"""Publishes the fused state every second and keeps alerts in step with it."""
import asyncio
import json
import logging
import time
import uuid

import paho.mqtt.publish as publish

from app.config import settings
from app.db import SessionLocal
from app.models.alert import Alert
from app.models.device import Device
from app.services.safety import safety

logger = logging.getLogger("SafetyLoop")


def mqtt_auth():
    if not settings.mqtt_username:
        return None
    return {"username": settings.mqtt_username, "password": settings.mqtt_password}


def sync_alerts(db, state, reasons):
    open_alerts = db.query(Alert).filter(
        Alert.device_id == settings.vehicle_id,
        Alert.alert_id.startswith("ALT_CV_"),
        Alert.status.in_(["ACTIVE", "ACKNOWLEDGED"]),
    ).all()
    if state == "SAFE":
        for a in open_alerts:
            a.status, a.resolved_at = "RESOLVED", time.time()
    else:
        severity = "CRITICAL" if state == "DANGER" else "WARNING"
        covered = any(a.severity in (severity, "CRITICAL") for a in open_alerts)
        exists = db.query(Device).filter(Device.device_id == settings.vehicle_id).first()
        if exists and not covered:
            if severity == "CRITICAL":
                for a in open_alerts:
                    a.status, a.resolved_at = "RESOLVED", time.time()
            db.add(Alert(
                alert_id=f"ALT_CV_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}",
                device_id=settings.vehicle_id, severity=severity, type=state,
                message=f"[{state}] " + ", ".join(reasons),
                sensor_snapshot=json.dumps({"reasons": reasons}),
                status="ACTIVE", created_at=time.time(),
            ))
    db.commit()


def publish_state(state, reasons):
    if settings.demo_mode: return
    publish.single(
        f"mineguard/{settings.vehicle_id}/cmd/risk",
        payload=json.dumps({"risk_state": state}), qos=1,
        hostname=settings.mqtt_host, port=settings.mqtt_port, auth=mqtt_auth(),
    )


async def run_safety_loop():
    while True:
        state, reasons = safety.evaluate()
        try:
            await asyncio.to_thread(publish_state, state, reasons)
        except Exception as e:
            logger.error("Could not publish risk state: %s", e)
        db = SessionLocal()
        try:
            sync_alerts(db, state, reasons)
        except Exception as e:
            db.rollback()
            logger.error("Alert sync failed: %s", e)
        finally:
            db.close()
        await asyncio.sleep(1)
