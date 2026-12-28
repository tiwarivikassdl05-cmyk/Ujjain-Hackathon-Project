from fastapi import APIRouter, Depends

from app.auth import get_current_user
from app.services.safety import safety

router = APIRouter(prefix="/safety", tags=["Safety"])


@router.get("/state")
def get_state(user: dict = Depends(get_current_user)):
    state, reasons = safety.evaluate()
    return {"risk_state": state, "reasons": reasons}
