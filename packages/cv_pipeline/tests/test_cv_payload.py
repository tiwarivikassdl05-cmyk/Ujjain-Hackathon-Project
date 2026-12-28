import pytest
import time
import json
import numpy as np
import builtins
import sys
import os
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../backend')))

from packages.cv_pipeline.main import create_telemetry_payload, get_demo_analysis, run_cv_analysis
from packages.cv_pipeline.cv_engine import evaluate_risk
from app.schemas.telemetry import CVTelemetrySchema

def test_telemetry_payload_schema_and_monotonicity():
    device_id = "CAM_TEST_01"

    vision_data = {
        "visibility_score": 0.9,
        "visibility_state": "CLEAR",
        "objects": []
    }

    payload1 = create_telemetry_payload(device_id, 1, "HEALTHY", "SAFE", vision_data)
    payload2 = create_telemetry_payload(device_id, 2, "HEALTHY", "SAFE", vision_data)

    assert payload2["sequence_no"] > payload1["sequence_no"]

    # Real Schema Validation!
    # Pydantic throws ValidationError if it fails
    parsed1 = CVTelemetrySchema(**payload1)
    parsed2 = CVTelemetrySchema(**payload2)

    assert parsed1.schema_version == "2.0"
    assert parsed1.device_id == "CAM_TEST_01"

def test_safety_failure_behavior():
    device_id = "CAM_TEST_01"

    # Requirement D & E: CV Analysis failure MUST NOT become SAFE
    payload_err = create_telemetry_payload(device_id, 3, "DEGRADED", "CAUTION", None, "Analysis failed", ["PIPELINE_ERROR"])

    assert payload_err["risk_state"] != "SAFE", "Error state MUST NOT fallback to SAFE"
    assert payload_err["pipeline_status"] == "DEGRADED"
    assert "PIPELINE_ERROR" in payload_err["reason_codes"]

    # Validate against REAL SCHEMA
    parsed_err = CVTelemetrySchema(**payload_err)
    assert parsed_err.pipeline_status == "DEGRADED"
    assert parsed_err.risk_state == "CAUTION"

def test_deterministic_demo_states():
    # Sequence 0 (SAFE)
    vis_score, vis_state, objects = get_demo_analysis(0)
    risk_state, reason_codes = evaluate_risk(vis_score, vis_state, objects)
    assert risk_state == "SAFE"

    # Sequence 10 (CAUTION)
    vis_score, vis_state, objects = get_demo_analysis(10)
    risk_state, reason_codes = evaluate_risk(vis_score, vis_state, objects)
    assert risk_state == "CAUTION"
    assert "MEDIUM" in objects[0]["proximity"]

    # Sequence 20 (DANGER)
    vis_score, vis_state, objects = get_demo_analysis(20)
    risk_state, reason_codes = evaluate_risk(vis_score, vis_state, objects)
    assert risk_state == "DANGER"
    assert "CLOSE" in objects[0]["proximity"]

def test_pipeline_crash_handling_mock(monkeypatch):
    import packages.cv_pipeline.main as main_module
    class DummyArgs:
        source = "dummy"
        no_gui = True
        device = "TEST_DEV"
        benchmark_frames = 1
        mqtt = False
        host = "localhost"
        port = 1883
        demo = False

    def mock_parse_args(*args, **kwargs): return DummyArgs()

    class MockCap:
        def isOpened(self): return True
        def read(self): return True, np.zeros((300, 400, 3), dtype=np.uint8)
        def release(self): pass

    monkeypatch.setattr("argparse.ArgumentParser.parse_args", mock_parse_args)
    monkeypatch.setattr("cv2.VideoCapture", lambda *args: MockCap())
    monkeypatch.setattr(main_module, "run_cv_analysis", lambda *a, **kw: (_ for _ in ()).throw(ValueError("Simulated crash")))

    printed_payloads = []
    original_print = builtins.print if 'builtins' in globals() else print

    def mock_print(*args, **kwargs):
        if len(args) == 1 and isinstance(args[0], str) and "schema_version" in args[0]:
            printed_payloads.append(json.loads(args[0]))

    monkeypatch.setattr("builtins.print", mock_print)
    monkeypatch.setattr("os.path.exists", lambda p: True)
    monkeypatch.setattr("cv2.dnn.readNet", lambda *a: type('MockNet', (), {})())

    main_module.main()

    assert len(printed_payloads) > 0
    payload = printed_payloads[0]

    assert payload["pipeline_status"] == "DEGRADED"
    assert payload["risk_state"] == "CAUTION"

    # Verify the payload is schema valid!
    CVTelemetrySchema(**payload)

def test_pipeline_camera_read_failure_mock(monkeypatch):
    import packages.cv_pipeline.main as main_module
    class DummyArgs:
        source = "0"
        no_gui = True
        device = "TEST_DEV"
        benchmark_frames = 1
        mqtt = False
        host = "localhost"
        port = 1883
        demo = False

    def mock_parse_args(*args, **kwargs): return DummyArgs()

    class MockCapBroken:
        def isOpened(self): return True
        def read(self): return False, None
        def release(self): pass

    monkeypatch.setattr("argparse.ArgumentParser.parse_args", mock_parse_args)
    monkeypatch.setattr("cv2.VideoCapture", lambda *args: MockCapBroken())

    printed_payloads = []
    def mock_print(*args, **kwargs):
        if len(args) == 1 and isinstance(args[0], str) and "schema_version" in args[0]:
            printed_payloads.append(json.loads(args[0]))

    monkeypatch.setattr("builtins.print", mock_print)
    monkeypatch.setattr("os.path.exists", lambda p: True)
    monkeypatch.setattr("cv2.dnn.readNet", lambda *a: type('MockNet', (), {})())

    main_module.main()

    assert len(printed_payloads) > 0
    payload = printed_payloads[0]

    # Read failure should yield OFFLINE and CAUTION
    assert payload["pipeline_status"] == "OFFLINE"
    assert payload["risk_state"] == "CAUTION"
    assert "PIPELINE_ERROR" in payload["reason_codes"]
    assert "Camera frame unavailable" in payload["error_detail"]

    # Must validate against the backend schema
    CVTelemetrySchema(**payload)
