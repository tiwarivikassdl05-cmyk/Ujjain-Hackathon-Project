"""Demo mode: simulated sensors drive the real safety logic. Never enable with hardware."""
import asyncio
import logging
import time

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from app.auth import get_current_user
from app.db import SessionLocal
from app.models.device import Device
from app.schemas.telemetry import CVTelemetrySchema
from app.services.safety import safety
from app.services.telemetry import ingest_cv_telemetry_payload

logger = logging.getLogger("Demo")
router = APIRouter(prefix="/demo", tags=["Demo"])
VEHICLE = "device001"


def obj(kind, proximity, box):
    return {"class": kind, "confidence": 0.9, "bbox": box, "proximity": proximity}


# name: (label, visibility, camera objects, distance in cm or "FAIL")
SCENARIOS = {
    "clear":    ("Clear road", "CLEAR", [], 250),
    "fog":      ("Dense fog", "LOW", [], 250),
    "person":   ("Person ahead", "CLEAR", [obj("person", "MEDIUM", [260, 180, 340, 380])], 160),
    "vehicle":  ("Vehicle close", "CLEAR", [obj("vehicle", "CLOSE", [120, 100, 520, 460])], 55),
    "fog_obstacle": ("Obstacle hidden by fog", "LOW", [], 22),
    "sensor_fail":  ("Range sensor failure", "CLEAR", [], "FAIL"),
}
TOUR = ["clear", "fog", "fog_obstacle", "clear", "person", "vehicle", "clear", "sensor_fail"]

state = {"scenario": "clear", "tour_start": None, "camera": None}


def current_name():
    if state["tour_start"] is None:
        return state["scenario"]
    return TOUR[int((time.time() - state["tour_start"]) // 8) % len(TOUR)]


def reading():
    name = current_name()
    label, visibility, objects, distance = SCENARIOS[name]
    cam = state["camera"]
    real = cam is not None and time.time() - cam["at"] < 2
    if real:
        visibility, objects = cam["visibility"], cam["objects"]
    return {"scenario": name, "label": label, "tour": state["tour_start"] is not None,
            "camera_source": "LIVE" if real else "SIMULATED", "visibility": visibility,
            "objects": objects, "distance_cm": None if distance == "FAIL" else distance,
            "range_ok": distance != "FAIL", "estop": safety.estop}


def tick():
    r = reading()
    status = "LIVE" if r["camera_source"] == "LIVE" else "SIMULATED"
    safety.update_cv(status, r["visibility"], r["objects"])
    safety.update_range(r["distance_cm"], r["range_ok"])
    now = int(time.time() * 1000)
    db = SessionLocal()
    try:
        device = db.query(Device).filter(Device.device_id == VEHICLE).first()
        if device:
            device.last_seen_at, device.online, device.state = time.time(), 1, "RUNNING"
            ingest_cv_telemetry_payload(db, CVTelemetrySchema(
                device_id=VEHICLE, timestamp_ms=now, sequence_no=now, pipeline_status=status,
                risk_state=safety.evaluate()[0], reason_codes=["DEMO"],
                vision={"visibility_score": {"CLEAR": 0.9, "REDUCED": 0.5, "LOW": 0.15}[r["visibility"]],
                        "visibility_state": r["visibility"], "objects": r["objects"]}))
            db.commit()
    except Exception as e:
        db.rollback()
        logger.error("Demo tick failed: %s", e)
    finally:
        db.close()


async def run_demo():
    while True:
        tick()
        await asyncio.sleep(0.5)


class Choice(BaseModel):
    scenario: str


class Camera(BaseModel):
    visibility: str
    objects: list


@router.get("/state")
def get_state(user: dict = Depends(get_current_user)):
    return reading()


@router.post("/scenario")
def set_scenario(choice: Choice, user: dict = Depends(get_current_user)):
    if choice.scenario == "tour":
        state["tour_start"] = time.time()
    elif choice.scenario in SCENARIOS:
        state["scenario"], state["tour_start"] = choice.scenario, None
    else:
        raise HTTPException(status_code=404, detail="Unknown scenario")
    return reading()


@router.post("/camera")
def real_camera(cam: Camera, request: Request):
    """The camera node on this same laptop reports real detections here."""
    if request.client.host not in ("127.0.0.1", "::1", "testclient"):
        raise HTTPException(status_code=403, detail="Local only")
    if cam.visibility not in ("CLEAR", "REDUCED", "LOW"):
        raise HTTPException(status_code=422, detail="Bad visibility")
    state["camera"] = {"at": time.time(), "visibility": cam.visibility, "objects": cam.objects}
    return {"ok": True}
