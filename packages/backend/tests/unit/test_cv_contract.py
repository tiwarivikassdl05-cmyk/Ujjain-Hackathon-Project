import pytest
from pydantic import ValidationError
from app.schemas.telemetry import CVTelemetrySchema

def get_valid_payload():
    return {
        "schema_version": "2.0",
        "device_id": "CAM_01",
        "timestamp_ms": 1000000,
        "sequence_no": 1,
        "pipeline_status": "HEALTHY",
        "vision": {
            "visibility_score": 0.5,
            "visibility_state": "REDUCED",
            "objects": [
                {"class": "vehicle", "confidence": 0.9, "bbox": [0,0,10,10], "proximity": "MEDIUM"}
            ]
        },
        "risk_state": "CAUTION",
        "reason_codes": ["REDUCED_VISIBILITY"]
    }

def test_valid_cv_payload():
    schema = CVTelemetrySchema(**get_valid_payload())
    assert schema.device_id == "CAM_01"

def test_bbox_validation():
    payload = get_valid_payload()
    
    # Wrong length
    payload["vision"]["objects"][0]["bbox"] = [0, 0, 10]
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)
        
    payload["vision"]["objects"][0]["bbox"] = [0, 0, 10, 10, 5]
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)
        
    # Invalid geometry
    payload["vision"]["objects"][0]["bbox"] = [20, 20, 10, 10]
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)

def test_object_class_validation():
    payload = get_valid_payload()
    payload["vision"]["objects"][0]["class"] = "bicycle" # Not allowed
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)

def test_timestamp_validation():
    payload = get_valid_payload()
    payload["timestamp_ms"] = -1
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)

def test_sequence_no_validation():
    payload = get_valid_payload()
    payload["sequence_no"] = 0
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)
    
    payload["sequence_no"] = -5
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)

def test_device_id_validation():
    payload = get_valid_payload()
    payload["device_id"] = ""
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)

def test_reason_codes_validation():
    payload = get_valid_payload()
    payload["reason_codes"] = [""] # empty string
    with pytest.raises(ValidationError):
        CVTelemetrySchema(**payload)

def test_pipeline_offline_payload():
    payload = {
        "schema_version": "2.0",
        "device_id": "CAM_01",
        "timestamp_ms": 1000000,
        "sequence_no": 1,
        "pipeline_status": "OFFLINE",
        "error_detail": "Camera disconnected",
        "vision": None,
        "risk_state": "CAUTION",
        "reason_codes": []
    }
    schema = CVTelemetrySchema(**payload)
    assert schema.pipeline_status == "OFFLINE"
    assert schema.vision is None
