import json
import time
from unittest.mock import MagicMock, patch
from app.models.device import Device
from app.models.telemetry import TelemetryReading
from packages.device_adapter.consumer import MQTTConsumer
from app.schemas.telemetry import TelemetryReadingSchema
from app.services.telemetry import ingest_telemetry_payload
import pytest

def test_mqtt_client_id_deterministic():
    from packages.device_adapter.consumer import MQTTConsumer
    from app.config import settings
    consumer = MQTTConsumer()
    # Paho mqtt stores client_id as bytes
    assert consumer.client._client_id == f"{settings.mqtt_client_id}_consumer".encode()

@pytest.mark.asyncio
async def test_backend_startup_consumer_disabled():
    from app.main import lifespan
    from fastapi import FastAPI
    from unittest.mock import patch, MagicMock

    app = FastAPI()
    with patch("app.main.settings") as mock_settings:
        mock_settings.embedded_mqtt_consumer = False
        mock_settings.jwt_secret_key = "test-secret-0123456789012345678901234567"
        with patch("app.main.mqtt_consumer") as mock_consumer:
            async with lifespan(app):
                pass
            mock_consumer.start.assert_not_called()

@pytest.mark.asyncio
async def test_backend_startup_consumer_enabled():
    from app.main import lifespan
    from fastapi import FastAPI
    from unittest.mock import patch, MagicMock

    app = FastAPI()
    with patch("app.main.settings") as mock_settings:
        mock_settings.embedded_mqtt_consumer = True
        mock_settings.jwt_secret_key = "test-secret-0123456789012345678901234567"
        with patch("app.main.mqtt_consumer") as mock_consumer:
            async with lifespan(app):
                pass
            mock_consumer.start.assert_called_once()
            mock_consumer.stop.assert_called_once()

def test_standalone_adapter_starts_consumer():
    import packages.device_adapter.adapter as adapter
    from unittest.mock import patch, MagicMock

    with patch("packages.device_adapter.adapter.mqtt_consumer") as mock_consumer:
        # Mock time.sleep to raise KeyboardInterrupt immediately
        with patch("packages.device_adapter.adapter.time.sleep", side_effect=KeyboardInterrupt):
            adapter.main()
            mock_consumer.start.assert_called_once()
            mock_consumer.stop.assert_called_once()

def test_shared_ingestion_service(db_session):
    d = Device(device_id="MQTT_D1", name="MQTT Device", registered_at=time.time())
    db_session.add(d)
    db_session.commit()

    payload = {
        "schema_version": "1.0",
        "device_id": "MQTT_D1",
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": 1,
        "sensors": {
            "vibration": {"accel_x": 0, "accel_y": 0, "accel_z": 9.8, "rms": 0, "unit": "g"},
            "temperature": {"value": 25.0, "unit": "C"},
            "belt_speed": {"value": 1.0, "unit": "m/s"},
            "motor_current": {"value": 10.0, "unit": "A"},
            "extra": []
        },
        "local_alert": {"active": False},
        "relay_state": "CLOSED",
        "wifi_rssi": -50,
        "free_heap_bytes": 40000
    }

    schema = TelemetryReadingSchema(**payload)
    ingest_telemetry_payload(db_session, schema)
    db_session.commit()

    r = db_session.query(TelemetryReading).filter(TelemetryReading.device_id == "MQTT_D1").first()
    assert r is not None
    assert r.temperature_c == 25.0

    d_updated = db_session.query(Device).filter(Device.device_id == "MQTT_D1").first()
    assert d_updated.online == 1
    assert d_updated.state == "RUNNING"

def test_shared_ingestion_unknown_device(db_session):
    payload = {
        "schema_version": "1.0",
        "device_id": "UNKNOWN",
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": 1,
        "sensors": {
            "vibration": {"accel_x": 0, "accel_y": 0, "accel_z": 9.8, "rms": 0, "unit": "g"},
            "temperature": {"value": 25.0, "unit": "C"},
            "belt_speed": {"value": 1.0, "unit": "m/s"},
            "motor_current": {"value": 10.0, "unit": "A"},
            "extra": []
        },
        "local_alert": {"active": False},
        "relay_state": "CLOSED",
        "wifi_rssi": -50,
        "free_heap_bytes": 40000
    }
    schema = TelemetryReadingSchema(**payload)

    with pytest.raises(ValueError):
        ingest_telemetry_payload(db_session, schema)

def test_mqtt_topic_parsing(db_session):
    consumer = MQTTConsumer()

    msg = MagicMock()
    msg.topic = "conveyor/MQTT_D2/telemetry"
    msg.payload = json.dumps({
        "schema_version": "1.0",
        "device_id": "MQTT_D2",
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": 1,
        "sensors": {
            "vibration": {"accel_x": 0, "accel_y": 0, "accel_z": 9.8, "rms": 0, "unit": "g"},
            "temperature": {"value": 25.0, "unit": "C"},
            "belt_speed": {"value": 1.0, "unit": "m/s"},
            "motor_current": {"value": 10.0, "unit": "A"},
            "extra": []
        },
        "local_alert": {"active": False},
        "relay_state": "CLOSED",
        "wifi_rssi": -50,
        "free_heap_bytes": 40000
    }).encode("utf-8")

    d = Device(device_id="MQTT_D2", name="MQTT Device 2", registered_at=time.time())
    db_session.add(d)
    db_session.commit()

    with patch("packages.device_adapter.consumer.SessionLocal", return_value=db_session):
        consumer.on_message(None, None, msg)
        r = db_session.query(TelemetryReading).filter(TelemetryReading.device_id == "MQTT_D2").first()
        assert r is not None

def test_mqtt_malformed_telemetry(db_session):
    consumer = MQTTConsumer()
    msg = MagicMock()
    msg.topic = "conveyor/MQTT_D3/telemetry"
    msg.payload = b'{"bad_json":'

    with patch("packages.device_adapter.consumer.SessionLocal", return_value=db_session):
        consumer.on_message(None, None, msg)

def test_mqtt_telemetry_device_id_mismatch(db_session):
    from packages.device_adapter.consumer import MQTTConsumer
    consumer = MQTTConsumer()

    msg = MagicMock()
    msg.topic = "conveyor/MISMATCH_D1/telemetry"
    # Payload has DIFFERENT device_id
    msg.payload = json.dumps({
        "schema_version": "1.0",
        "device_id": "WRONG_ID",
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": 1,
        "sensors": {
            "vibration": {"accel_x": 0, "accel_y": 0, "accel_z": 9.8, "rms": 0, "unit": "g"},
            "temperature": {"value": 25.0, "unit": "C"},
            "belt_speed": {"value": 1.0, "unit": "m/s"},
            "motor_current": {"value": 10.0, "unit": "A"},
            "extra": []
        },
        "local_alert": {"active": False},
        "relay_state": "CLOSED",
        "wifi_rssi": -50,
        "free_heap_bytes": 40000
    }).encode("utf-8")

    # Must reject without persisting
    with patch("packages.device_adapter.consumer.SessionLocal", return_value=db_session):
        consumer.on_message(None, None, msg)
        r = db_session.query(TelemetryReading).filter(TelemetryReading.device_id == "MISMATCH_D1").first()
        assert r is None
        r2 = db_session.query(TelemetryReading).filter(TelemetryReading.device_id == "WRONG_ID").first()
        assert r2 is None

def test_mqtt_heartbeat_validation(db_session):
    from packages.device_adapter.consumer import MQTTConsumer
    consumer = MQTTConsumer()

    # Register device
    d = Device(device_id="HB_D1", name="HB", registered_at=time.time(), online=0, state="OFFLINE")
    db_session.add(d)
    db_session.commit()

    # Valid heartbeat
    msg = MagicMock()
    msg.topic = "conveyor/HB_D1/heartbeat"
    msg.payload = json.dumps({
        "device_id": "HB_D1",
        "timestamp_ms": int(time.time() * 1000),
        "state": "RUNNING"
    }).encode("utf-8")

    with patch("packages.device_adapter.consumer.SessionLocal", return_value=db_session):
        consumer.on_message(None, None, msg)
        d_updated = db_session.query(Device).filter(Device.device_id == "HB_D1").first()
        assert d_updated.online == 1
        assert d_updated.state == "RUNNING"

    # Malformed heartbeat (missing timestamp_ms)
    msg_bad = MagicMock()
    msg_bad.topic = "conveyor/HB_D1/heartbeat"
    msg_bad.payload = json.dumps({
        "device_id": "HB_D1"
    }).encode("utf-8")

    with patch("packages.device_adapter.consumer.SessionLocal", return_value=db_session):
        # Should not crash, caught by validation
        consumer.on_message(None, None, msg_bad)

def test_mqtt_mineguard_heartbeat(db_session):
    from packages.device_adapter.consumer import MQTTConsumer
    consumer = MQTTConsumer()

    # Register MineGuard device
    d = Device(device_id="CAM_MINE_HB", name="Mine Camera", registered_at=time.time(), online=0, state="OFFLINE")
    db_session.add(d)
    db_session.commit()

    # Valid MineGuard heartbeat payload matching simulator main.py
    msg = MagicMock()
    msg.topic = "mineguard/CAM_MINE_HB/heartbeat"
    msg.payload = json.dumps({
        "device_id": "CAM_MINE_HB",
        "timestamp_ms": int(time.time() * 1000),
        "state": "RUNNING"
    }).encode("utf-8")

    with patch("packages.device_adapter.consumer.SessionLocal", return_value=db_session):
        consumer.on_message(None, None, msg)
        d_updated = db_session.query(Device).filter(Device.device_id == "CAM_MINE_HB").first()
        assert d_updated.online == 1
        assert d_updated.state == "RUNNING"
        assert d_updated.last_seen_at is not None

def test_mqtt_subscriptions_include_mineguard():
    from packages.device_adapter.consumer import MQTTConsumer
    consumer = MQTTConsumer()
    mock_client = MagicMock()
    consumer.on_connect(mock_client, None, None, 0)

    # Prove that normal startup does not repeatedly subscribe
    assert mock_client.subscribe.call_count == 1, "Should only call subscribe once with a list of topics"

    # Check the topics passed in the single list
    call_args = mock_client.subscribe.call_args[0][0]
    subscribed_topics = [topic_tuple[0] for topic_tuple in call_args]

    assert "conveyor/+/heartbeat" in subscribed_topics
    assert "mineguard/+/heartbeat" in subscribed_topics
    assert "mineguard/+/cv-telemetry" in subscribed_topics

def test_mqtt_cv_telemetry_ingestion(db_session):
    from packages.device_adapter.consumer import MQTTConsumer
    from app.models.telemetry import CVTelemetryReading
    from app.models.alert import Alert
    consumer = MQTTConsumer()

    # Register MineGuard camera device
    device_id = "CAM_MINE_MQTT_01"
    d = Device(device_id=device_id, name="Mine Camera 01", registered_at=time.time(), online=0, state="OFFLINE")
    db_session.add(d)
    db_session.commit()

    # Realistic CV telemetry payload matching schema 2.0 (DANGER state with CLOSE obstacle)
    payload = {
        "schema_version": "2.0",
        "device_id": device_id,
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": 1,
        "pipeline_status": "HEALTHY",
        "vision": {
            "visibility_score": 0.35,
            "visibility_state": "REDUCED",
            "objects": [
                {
                    "class": "vehicle",
                    "confidence": 0.92,
                    "bbox": [50, 50, 400, 400],
                    "proximity": "CLOSE"
                }
            ]
        },
        "risk_state": "DANGER",
        "reason_codes": ["CLOSE_VEHICLE", "REDUCED_VISIBILITY"]
    }

    msg = MagicMock()
    msg.topic = f"mineguard/{device_id}/cv-telemetry"
    msg.payload = json.dumps(payload).encode("utf-8")

    with patch("packages.device_adapter.consumer.SessionLocal", return_value=db_session):
        consumer.on_message(None, None, msg)

        # 1. Verify CV telemetry record persisted in database
        reading = db_session.query(CVTelemetryReading).filter(
            CVTelemetryReading.device_id == device_id,
            CVTelemetryReading.sequence_no == 1
        ).first()
        assert reading is not None
        assert reading.pipeline_status == "HEALTHY"
        assert reading.risk_state == "DANGER"
        assert reading.visibility_score == 0.35
        assert reading.visibility_state == "REDUCED"
        assert reading.reason_codes == ["CLOSE_VEHICLE", "REDUCED_VISIBILITY"]
        assert len(reading.objects_json) == 1
        assert reading.objects_json[0]["class"] == "vehicle"
        assert reading.objects_json[0]["proximity"] == "CLOSE"

        # 2. Verify device status updated
        d_updated = db_session.query(Device).filter(Device.device_id == device_id).first()
        assert d_updated.online == 1
        assert d_updated.state == "RUNNING"
        assert d_updated.last_seen_at is not None

        # 3. Verify alert generated via safety loop for DANGER state
        from app.services.safety import SafetyState
        from app.services.safety_loop import sync_alerts
        safety = SafetyState()
        with patch("app.services.safety_loop.settings.vehicle_id", device_id):
            safety.update_cv("HEALTHY", "REDUCED", [{"class": "vehicle", "proximity": "CLOSE"}])
            safety.update_range(200, True)
            state, reasons = safety.evaluate()
            assert state == "DANGER"
            sync_alerts(db_session, state, reasons)
        alert = db_session.query(Alert).filter(
            Alert.device_id == device_id,
            Alert.status == "ACTIVE"
        ).first()
        assert alert is not None
        assert alert.severity == "CRITICAL"
        assert alert.type == "DANGER"

def test_mqtt_cv_telemetry_device_id_mismatch(db_session):
    from packages.device_adapter.consumer import MQTTConsumer
    consumer = MQTTConsumer()

    device_id = "CAM_TEST_MISMATCH"
    d = Device(device_id=device_id, name="Test Camera", registered_at=time.time())
    db_session.add(d)
    db_session.commit()

    msg = MagicMock()
    msg.topic = f"mineguard/{device_id}/cv-telemetry"

    # Payload has DIFFERENT device_id
    payload = {
        "schema_version": "2.0",
        "device_id": "WRONG_ID",
        "timestamp_ms": int(time.time() * 1000),
        "sequence_no": 1,
        "pipeline_status": "HEALTHY",
        "vision": {
            "visibility_score": 1.0,
            "visibility_state": "CLEAR",
            "objects": []
        },
        "risk_state": "SAFE",
        "reason_codes": []
    }
    msg.payload = json.dumps(payload).encode("utf-8")

    # Should be rejected because topic device ID doesn't match payload device ID
    consumer.on_message(consumer.client, None, msg)

    # Verify reading was NOT ingested
    from app.models.telemetry import CVTelemetryReading
    count = db_session.query(CVTelemetryReading).filter(CVTelemetryReading.device_id == device_id).count()
    assert count == 0
