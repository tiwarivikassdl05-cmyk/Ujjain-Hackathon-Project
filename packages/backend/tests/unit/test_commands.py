import json
import pytest
from unittest.mock import patch
from app.services.safety import safety

def test_emergency_stop_command(client, auth_headers):
    client.post("/api/v1/devices", json={"device_id": "CMD_D1", "name": "Cmd Device"}, headers=auth_headers)

    try:
        with patch("paho.mqtt.publish.single") as mock_pub:
            res = client.post("/api/v1/devices/CMD_D1/commands/emergency_stop", json={"reason": "Test E-Stop"}, headers=auth_headers)
            assert res.status_code == 200
            data = res.json()
            assert data["command"] == "EMERGENCY_STOP"
            assert data["status"] == "SENT"
            assert "command_id" in data
            mock_pub.assert_called_once()

            args, kwargs = mock_pub.call_args
            topic = args[0]
            payload = kwargs.get("payload")
            assert topic == "mineguard/CMD_D1/cmd/stop"
            assert json.loads(payload) == {"active": True}
            assert kwargs.get("retain") is True
    finally:
        safety.estop = False

def test_emergency_stop_publish_failure(client, auth_headers):
    client.post("/api/v1/devices", json={"device_id": "CMD_D3", "name": "Cmd Device 3"}, headers=auth_headers)

    # Mock publish to raise Exception
    try:
        with patch("paho.mqtt.publish.single", side_effect=Exception("Broker down")):
            res = client.post("/api/v1/devices/CMD_D3/commands/emergency_stop", json={"reason": "Fail Test"}, headers=auth_headers)
            # Verify it does NOT swallow error and return SENT
            assert res.status_code == 503
            data = res.json()
            assert data["detail"] == "Failed to deliver command to MQTT broker"
    finally:
        safety.estop = False

def test_resume_command(client, auth_headers):
    client.post("/api/v1/devices", json={"device_id": "CMD_D2", "name": "Cmd Device 2"}, headers=auth_headers)

    with patch("paho.mqtt.publish.single") as mock_pub:
        res = client.post("/api/v1/devices/CMD_D2/commands/resume", headers=auth_headers)
        assert res.status_code == 200
        data = res.json()
        assert data["command"] == "RESUME"
        assert data["status"] == "SENT"
        mock_pub.assert_called_once()

        args, kwargs = mock_pub.call_args
        topic = args[0]
        payload = kwargs.get("payload")
        assert topic == "mineguard/CMD_D2/cmd/stop"
        assert json.loads(payload) == {"active": False}
        assert kwargs.get("retain") is True

def test_command_unknown_device(client, auth_headers):
    res = client.post("/api/v1/devices/UNKNOWN/commands/emergency_stop", json={"reason": "Test E-Stop"}, headers=auth_headers)
    assert res.status_code == 404
