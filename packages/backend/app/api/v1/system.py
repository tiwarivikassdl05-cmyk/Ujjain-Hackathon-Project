import time
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.db import get_db

router = APIRouter(tags=["System"])


def check_db_health(db: Session):
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        raise HTTPException(status_code=503, detail="Database unreachable")
    return {
        "status": "healthy",
        "db": "ok",
        "timestamp_ms": int(time.time() * 1000),
    }


@router.get("/health")
def get_health(db: Session = Depends(get_db)):
    """System health check (no auth required)."""
    return check_db_health(db)
