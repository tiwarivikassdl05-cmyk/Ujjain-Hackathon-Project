from fastapi import APIRouter
from app.config import settings
from app.api.v1 import system, auth, devices, telemetry, alerts, commands, analytics, safety, demo

api_v1_router = APIRouter(prefix="/api/v1")

api_v1_router.include_router(system.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(devices.router)
api_v1_router.include_router(telemetry.router)
api_v1_router.include_router(alerts.router)
api_v1_router.include_router(commands.router)
api_v1_router.include_router(analytics.router)
api_v1_router.include_router(safety.router)
if settings.demo_mode: api_v1_router.include_router(demo.router)
