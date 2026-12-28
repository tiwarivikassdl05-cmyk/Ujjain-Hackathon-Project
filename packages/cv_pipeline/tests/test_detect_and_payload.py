import json
import sys
import types
from unittest.mock import MagicMock, patch

import numpy as np
import pytest

# Stub ultralytics only if not installed in this test environment
if "ultralytics" not in sys.modules:
    fake_ultra = types.ModuleType("ultralytics")
    fake_ultra.YOLO = MagicMock()
    sys.modules["ultralytics"] = fake_ultra

from packages.cv_pipeline import main as cv_main


class FakeTensor:
    def __init__(self, vals):
        self._vals = vals

    def tolist(self):
        return list(self._vals)


class FakeBox:
    def __init__(self, cls_id, conf, xyxy):
        self.cls = cls_id
        self.conf = conf
        self.xyxy = [FakeTensor(xyxy)]


class FakeResult:
    def __init__(self, boxes):
        self.boxes = boxes


class FakeModel:
    names = {0: "person", 2: "car", 3: "motorcycle", 5: "bus", 7: "truck", 16: "dog"}

    def __init__(self, boxes):
        self._boxes = boxes

    def __call__(self, frame, conf=0.4, verbose=False):
        return [FakeResult(self._boxes)]


def test_detect_maps_coco_classes_clamps_bbox_and_computes_proximity():
    frame = np.zeros((500, 640, 3), dtype=np.uint8)
    model = FakeModel([
        FakeBox(0, 0.91234, [-5, 10, 100, 260]),   # person, height 260/500 = 0.52 -> CLOSE
        FakeBox(7, 0.7789, [10, 50, 120, 150]),    # truck -> vehicle, 100/500 = 0.20 -> MEDIUM
        FakeBox(2, 0.65, [0, 0, 40, 50]),          # car -> vehicle, 50/500 = 0.10 -> FAR
        FakeBox(16, 0.99, [0, 0, 200, 200]),       # dog -> ignored
    ])
    objs = cv_main.detect(model, frame)
    assert objs == [
        {"class": "person", "confidence": 0.912, "bbox": [0, 10, 100, 260], "proximity": "CLOSE"},
        {"class": "vehicle", "confidence": 0.779, "bbox": [10, 50, 120, 150], "proximity": "MEDIUM"},
        {"class": "vehicle", "confidence": 0.65, "bbox": [0, 0, 40, 50], "proximity": "FAR"},
    ]


def test_enhance_preserves_shape_and_dtype():
    frame = np.full((120, 160, 3), 100, dtype=np.uint8)
    out = cv_main.enhance(frame)
    assert out.shape == frame.shape
    assert out.dtype == np.uint8


def test_main_publishes_schema_2_payload_with_fake_model():
    frame = np.zeros((400, 400, 3), dtype=np.uint8)
    frame[::20, :] = 255  # high contrast so visibility is CLEAR
    fake_model = FakeModel([FakeBox(0, 0.88, [20, 40, 180, 260])])  # CLOSE person (220/400)

    mock_cap = MagicMock()
    mock_cap.read.return_value = (True, frame)

    mock_client = MagicMock()
    published = []

    def capture_publish(topic, payload, qos=0):
        published.append((topic, json.loads(payload), qos))
        raise KeyboardInterrupt()

    mock_client.publish.side_effect = capture_publish

    mock_server = MagicMock()

    with patch.object(sys, "argv", ["main.py", "--source", "0"]), \
         patch.object(cv_main, "YOLO", return_value=fake_model), \
         patch.object(cv_main.cv2, "VideoCapture", return_value=mock_cap), \
         patch.object(cv_main.mqtt, "Client", return_value=mock_client), \
         patch.object(cv_main, "ThreadingHTTPServer", return_value=mock_server):
        with pytest.raises(KeyboardInterrupt):
            cv_main.main()

    assert len(published) == 1
    topic, payload, qos = published[0]
    assert topic == f"mineguard/{cv_main.VEHICLE_ID}/cv-telemetry"
    assert qos == 1
    assert payload["schema_version"] == "2.0"
    assert payload["device_id"] == cv_main.VEHICLE_ID
    assert isinstance(payload["timestamp_ms"], int)
    assert isinstance(payload["sequence_no"], int)
    assert payload["pipeline_status"] == "LIVE"
    assert payload["risk_state"] == "DANGER"
    assert "CLOSE_PERSON" in payload["reason_codes"]
    assert payload["vision"]["objects"][0]["class"] == "person"
    assert payload["vision"]["objects"][0]["proximity"] == "CLOSE"
    assert cv_main.latest_jpeg is not None
