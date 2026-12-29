import time
import asyncio
import sys
import os

# Ensure project root is in pythonpath to import sibling packages like device_adapter and ai_service
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')))

from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Depends
from sqlalchemy.orm import Session
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from app.config import settings
from app.db import Base, engine, get_db
from app.api.router import api_v1_router
from app.api.v1.system import check_db_health
from app.websocket.gateway import ws_router
from app.services.status_monitor import monitor_device_status
from app.services.safety_loop import run_safety_loop

try:
    from packages.device_adapter.consumer import mqtt_consumer
except ImportError:
    mqtt_consumer = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.jwt_secret_key.startswith(("CHANGE_ME", "dev_insecure")) or len(settings.jwt_secret_key) < 32:
        raise RuntimeError("Set a random JWT_SECRET_KEY (32+ characters) in .env")
    Base.metadata.create_all(bind=engine)
    
    if settings.embedded_mqtt_consumer and mqtt_consumer:
        mqtt_consumer.start()
        
    status_task = asyncio.create_task(monitor_device_status())
    
    safety_task = asyncio.create_task(run_safety_loop())
    if settings.demo_mode:
        from app.api.v1.demo import run_demo
        demo_task = asyncio.create_task(run_demo())

    yield

    if settings.demo_mode:
        demo_task.cancel()
    safety_task.cancel()
    
    status_task.cancel()
    if settings.embedded_mqtt_consumer and mqtt_consumer:
        mqtt_consumer.stop()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="MineGuard AI — Driver-Assistance Warning Prototype for Low Visibility (SIH26007)",
    lifespan=lifespan,
)

@app.exception_handler(StarletteHTTPException)
async def custom_http_exception_handler(request: Request, exc: StarletteHTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "detail": exc.detail,
            "error_code": "API_ERROR",
            "timestamp_ms": int(time.time() * 1000)
        }
    )

@app.exception_handler(RequestValidationError)
async def custom_validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "detail": str(exc.errors()),
            "error_code": "VALIDATION_ERROR",
            "timestamp_ms": int(time.time() * 1000)
        }
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health", tags=["System"])
def root_health(db: Session = Depends(get_db)):
    return check_db_health(db)

app.include_router(api_v1_router)
app.include_router(ws_router)
