import json
import logging
import time
import paho.mqtt.client as mqtt
from pydantic import ValidationError

from app.config import settings
from app.db import SessionLocal
from app.schemas.telemetry import TelemetryReadingSchema, HeartbeatSchema, StatusSchema, CVTelemetrySchema
from app.services.telemetry import ingest_telemetry_payload, ingest_cv_telemetry_payload
from app.models.device import Device
from app.services.safety import safety

logger = logging.getLogger("MQTTConsumer")

class MQTTConsumer:
    def __init__(self):
        self.client = mqtt.Client(client_id=f"{settings.mqtt_client_id}_consumer")
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = self.on_message
        if settings.mqtt_username:
            self.client.username_pw_set(settings.mqtt_username, settings.mqtt_password)

    def on_disconnect(self, client, userdata, rc):
        logger.warning(f"MQTT Disconnected with rc {rc}")

    def start(self):
        try:
            self.client.connect(settings.mqtt_host, settings.mqtt_port, keepalive=60)
            self.client.loop_start()
            logger.info(f"Connected to MQTT Broker at {settings.mqtt_host}:{settings.mqtt_port}")
        except Exception as e:
            logger.warning(f"MQTT Consumer failed to connect: {e}")

    def stop(self):
        self.client.loop_stop()
        self.client.disconnect()

    def on_connect(self, client, userdata, flags, rc):
        if rc == 0:
            topics = [
                ("conveyor/+/telemetry", 1),
                ("conveyor/+/heartbeat", 0),
                ("conveyor/+/status", 1),
                ("mineguard/+/cv-telemetry", 1),
                ("mineguard/+/heartbeat", 0),
                ("mineguard/+/range", 0)
            ]
            client.subscribe(topics)
            logger.info("Subscribed to MQTT topics.")
        else:
            logger.error(f"Failed to connect to MQTT broker, return code {rc}")

    def on_message(self, client, userdata, msg):
        topic_parts = msg.topic.split("/")
        if len(topic_parts) < 3:
            return
            
        device_id = topic_parts[1]
        msg_type = topic_parts[2]
        
        try:
            payload = json.loads(msg.payload.decode("utf-8"))
        except json.JSONDecodeError:
            logger.error(f"Malformed JSON on {msg.topic}")
            return

        db = SessionLocal()
        try:
            if msg_type == "telemetry":
                self.handle_telemetry(db, device_id, payload)
            elif msg_type == "cv-telemetry":
                self.handle_cv_telemetry(db, device_id, payload)
            elif msg_type == "range":
                self.handle_range(db, device_id, payload)
            elif msg_type == "heartbeat":
                self.handle_heartbeat(db, device_id, payload)
            elif msg_type == "status":
                self.handle_status(db, device_id, payload)
            db.commit()
        except ValidationError as e:
            logger.error(f"Validation error on {msg.topic}: {e}")
            db.rollback()
        except ValueError as e:
            logger.error(f"Value error on {msg.topic}: {e}")
            db.rollback()
        except Exception as e:
            logger.error(f"Unexpected error on {msg.topic}: {e}")
            db.rollback()
        finally:
            db.close()

    def handle_telemetry(self, db, topic_device_id, payload):
        schema = TelemetryReadingSchema(**payload)
        if schema.device_id != topic_device_id:
            raise ValueError(f"Telemetry topic device_id {topic_device_id} != payload device_id {schema.device_id}")
        ingest_telemetry_payload(db, schema)

    def handle_heartbeat(self, db, topic_device_id, payload):
        schema = HeartbeatSchema(**payload)
        if schema.device_id != topic_device_id:
            raise ValueError(f"Heartbeat topic device_id {topic_device_id} != payload device_id {schema.device_id}")
            
        db_device = db.query(Device).filter(Device.device_id == topic_device_id).first()
        if db_device:
            db_device.last_seen_at = time.time()
            db_device.online = 1
            if schema.state:
                db_device.state = schema.state

    def handle_status(self, db, topic_device_id, payload):
        schema = StatusSchema(**payload)
        if schema.device_id != topic_device_id:
            raise ValueError(f"Status topic device_id {topic_device_id} != payload device_id {schema.device_id}")
            
        db_device = db.query(Device).filter(Device.device_id == topic_device_id).first()
        if db_device:
            db_device.last_seen_at = time.time()
            db_device.online = 1
            if schema.state:
                db_device.state = schema.state
            if schema.firmware_version:
                db_device.firmware_version = schema.firmware_version

    def handle_range(self, db, topic_device_id, payload):
        if topic_device_id != settings.vehicle_id:
            return
        cm = int(payload["distance_cm"])
        safety.update_range(None if cm < 0 else cm, bool(payload.get("sensor_ok", True)))
        db_device = db.query(Device).filter(Device.device_id == topic_device_id).first()
        if db_device:
            db_device.last_seen_at = time.time()
            db_device.online = 1

    def handle_cv_telemetry(self, db, topic_device_id, payload):
        schema = CVTelemetrySchema(**payload)
        if schema.device_id != topic_device_id:
            raise ValueError(f"CV Telemetry topic device_id {topic_device_id} != payload device_id {schema.device_id}")
        if topic_device_id == settings.vehicle_id:
            vision = schema.vision
            safety.update_cv(
                schema.pipeline_status.value,
                vision.visibility_state.value if vision else None,
                [{"class": o.class_name.value, "proximity": o.proximity.value} for o in vision.objects] if vision else [],
            )
        ingest_cv_telemetry_payload(db, schema)

mqtt_consumer = MQTTConsumer()

if __name__ == "__main__":
    mqtt_consumer.start()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        mqtt_consumer.stop()
