import pytest
from unittest.mock import patch, MagicMock
import sys
import json
import numpy as np

# Adjust path to import main
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from packages.cv_pipeline.main import main, create_telemetry_payload

@patch('packages.cv_pipeline.main.cv2')
@patch('paho.mqtt.client.Client')
@patch('sys.argv', ['main.py', '--mqtt', '--source', '0', '--benchmark-frames', '20'])
def test_mqtt_publishing_success(mock_mqtt, mock_cv2):
    mock_client_instance = MagicMock()
    mock_mqtt.return_value = mock_client_instance

    # Mock cv2 dependencies
    mock_cap = MagicMock()
    mock_cv2.VideoCapture.return_value = mock_cap
    mock_cap.isOpened.return_value = True

    dummy_frame = np.zeros((300, 300, 3), dtype=np.uint8)
    mock_cap.read.return_value = (True, dummy_frame)

    mock_net = MagicMock()
    mock_cv2.dnn.readNet.return_value = mock_net
    mock_net.forward.return_value = np.zeros((1, 1, 0, 7))

    with patch('os.path.exists', return_value=True):
        main()

    mock_mqtt.assert_called_once()
    mock_client_instance.connect.assert_called_once()
    mock_client_instance.loop_start.assert_called_once()

    assert mock_client_instance.publish.call_count == 2

    args, kwargs = mock_client_instance.publish.call_args_list[0]
    topic, payload_str = args
    assert topic == "mineguard/CAM_MINE_01/cv-telemetry"
    assert kwargs['qos'] == 1

    payload = json.loads(payload_str)
    assert payload["schema_version"] == "2.0"
    assert payload["sequence_no"] == 10
    assert payload["device_id"] == "CAM_MINE_01"
    assert payload["pipeline_status"] in ("HEALTHY", "LIVE")

    args, kwargs = mock_client_instance.publish.call_args_list[1]
    payload2 = json.loads(args[1])
    assert payload2["sequence_no"] == 20

    mock_client_instance.loop_stop.assert_called_once()
    mock_client_instance.disconnect.assert_called_once()

@patch('packages.cv_pipeline.main.cv2')
@patch('paho.mqtt.client.Client')
@patch('sys.argv', ['main.py', '--mqtt', '--source', '0', '--benchmark-frames', '10'])
def test_mqtt_publishing_missing_model_fallback(mock_mqtt, mock_cv2):
    mock_client_instance = MagicMock()
    mock_mqtt.return_value = mock_client_instance

    # Mock cv2 dependencies for the LIVE webcam run
    mock_cap = MagicMock()
    mock_cv2.VideoCapture.return_value = mock_cap
    mock_cap.isOpened.return_value = True

    dummy_frame = np.zeros((300, 300, 3), dtype=np.uint8)
    mock_cap.read.return_value = (True, dummy_frame)

    with patch('os.path.exists', return_value=False):
        main()

    # Should connect
    mock_client_instance.connect.assert_called_once()

    # Should publish LIVE payload but without object detection
    mock_client_instance.publish.assert_called_once()
    args, kwargs = mock_client_instance.publish.call_args
    assert args[0] == "mineguard/CAM_MINE_01/cv-telemetry"

    payload = json.loads(args[1])
    assert payload["pipeline_status"] == "LIVE"
    assert payload["risk_state"] == "DANGER" # Since objects=[] and visibility is LOW (black frame)
