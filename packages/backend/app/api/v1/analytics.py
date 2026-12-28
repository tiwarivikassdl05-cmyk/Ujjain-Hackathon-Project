from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/devices/{device_id}/analytics", tags=["Analytics"])

@router.get("/health")
def get_health_analytics(device_id: str):
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Health analytics activates in P7")

@router.get("/predictions")
def get_predictions(device_id: str):
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Predictions activate in P7")

@router.get("/anomalies")
def get_anomalies(device_id: str):
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Anomalies activate in P7")
