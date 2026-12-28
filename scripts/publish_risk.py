#!/usr/bin/env python3
"""Utility script to publish risk_state commands to the MineGuard ESP8266.
Usage: python publish_risk.py <RISK>
where <RISK> is one of SAFE, CAUTION, DANGER.
The script reads MQTT connection parameters from environment variables:
    MQTT_HOST, MQTT_PORT, DEVICE_ID
If not set, defaults are used (adjust as needed).
"""
import os, sys, json
from paho.mqtt.publish import single

def main():
    if len(sys.argv) != 2:
        print("Usage: publish_risk.py <SAFE|CAUTION|DANGER>")
        sys.exit(1)
    risk = sys.argv[1].upper()
    if risk not in {"SAFE", "CAUTION", "DANGER"}:
        print("Invalid risk state. Choose SAFE, CAUTION, or DANGER.")
        sys.exit(1)
    host = os.getenv("MQTT_HOST", "localhost")
    port = int(os.getenv("MQTT_PORT", "1883"))
    device_id = os.getenv("DEVICE_ID", "device001")
    topic = f"mineguard/{device_id}/cmd/risk"
    payload = json.dumps({"risk_state": risk})
    try:
        single(topic, payload=payload, hostname=host, port=port)
        print(f"Published {risk} to {topic} on {host}:{port}")
    except Exception as e:
        print("Failed to publish:", e)
        sys.exit(1)

if __name__ == "__main__":
    main()
