import json
import logging
import time
from typing import Any

import paho.mqtt.client as mqtt

from app.config import settings

logger = logging.getLogger("RiskPublisher")

VALID_RISK_STATES = {"SAFE", "CAUTION", "DANGER"}

class RiskPublisher:
    def __init__(self) -> None:
        client_id = f"{settings.mqtt_client_id}_risk_publisher"
        self.client = mqtt.Client(client_id=client_id)
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = self.on_message

    def on_connect(self, client: mqtt.Client, userdata: Any, flags: dict, rc: int) -> None:
        if rc == 0:
            topic = "mineguard/+/cv-telemetry"
            client.subscribe([(topic, 1)])
            logger.info("RiskPublisher connected and subscribed to %s", topic)
        else:
            logger.error("RiskPublisher failed to connect, rc=%s", rc)

    def on_disconnect(self, client: mqtt.Client, userdata: Any, rc: int) -> None:
        logger.warning("RiskPublisher disconnected from broker (rc=%s)", rc)

    def on_message(self, client: mqtt.Client, userdata: Any, msg: mqtt.MQTTMessage) -> None:
        parts = msg.topic.split('/')
        if len(parts) != 3:
            logger.error("Unexpected topic format: %s", msg.topic)
            return
        _, topic_device_id, _ = parts
        try:
            payload = json.loads(msg.payload.decode('utf-8'))
        except json.JSONDecodeError:
            logger.error("Malformed JSON on %s", msg.topic)
            return
        payload_device_id = payload.get('device_id')
        risk_state = payload.get('risk_state')
        if not payload_device_id or not risk_state:
            logger.error("Missing required fields in payload on %s", msg.topic)
            return
        if payload_device_id != topic_device_id:
            logger.error("Device ID mismatch: topic %s vs payload %s", topic_device_id, payload_device_id)
            return
        if risk_state not in VALID_RISK_STATES:
            logger.error("Unsupported risk_state '%s' from device %s", risk_state, topic_device_id)
            return
        out_topic = f"mineguard/{topic_device_id}/cmd/risk"
        out_payload = json.dumps({"risk_state": risk_state})
        try:
            client.publish(out_topic, payload=out_payload, qos=1)
            logger.info("Published risk command for device %s: %s", topic_device_id, out_payload)
        except Exception as e:
            logger.error("Failed to publish risk command for %s: %s", topic_device_id, e)

    def start(self) -> None:
        try:
            self.client.connect(settings.mqtt_host, settings.mqtt_port, keepalive=60)
            self.client.loop_start()
            logger.info("RiskPublisher connecting to %s:%s", settings.mqtt_host, settings.mqtt_port)
        except Exception as e:
            logger.error("RiskPublisher connection failed: %s", e)

    def stop(self) -> None:
        self.client.loop_stop()
        self.client.disconnect()
        logger.info("RiskPublisher stopped")

if __name__ == "__main__":
    publisher = RiskPublisher()
    publisher.start()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        publisher.stop()
