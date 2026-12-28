import time
from fastapi import APIRouter

router = APIRouter(tags=["System"])

@router.get("/health")
def get_health():
    """System health check (no auth required)."""
    return {
        "status": "healthy",
        "db": "ok",
        "redis": "ok",
        "mqtt_broker": "ok",
        "devices_online": 0,
        "timestamp_ms": int(time.time() * 1000),
    }
