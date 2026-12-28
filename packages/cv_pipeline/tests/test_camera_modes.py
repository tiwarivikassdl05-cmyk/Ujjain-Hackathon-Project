import pytest
from unittest.mock import patch, MagicMock
import json
import sys
import os

# Add parent directory to path so packages can be imported
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from packages.cv_pipeline.main import create_telemetry_payload

def test_payload_offline():
    payload = create_telemetry_payload("CAM_01", 1, "OFFLINE", "CAUTION", None, "Camera open failed", ["PIPELINE_ERROR"])
    assert payload["pipeline_status"] == "OFFLINE"
    assert payload["error_detail"] == "Camera open failed"
    assert "PIPELINE_ERROR" in payload["reason_codes"]

def test_payload_simulated():
    vision_data = {"visibility_score": 0.9, "visibility_state": "CLEAR", "objects": []}
    payload = create_telemetry_payload("CAM_01", 1, "SIMULATED", "SAFE", vision_data)
    assert payload["pipeline_status"] == "SIMULATED"
    assert payload["risk_state"] == "SAFE"

def test_payload_live():
    vision_data = {"visibility_score": 0.9, "visibility_state": "CLEAR", "objects": []}
    payload = create_telemetry_payload("CAM_01", 1, "LIVE", "SAFE", vision_data)
    assert payload["pipeline_status"] == "LIVE"
    assert payload["risk_state"] == "SAFE"
