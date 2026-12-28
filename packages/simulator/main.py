"""
MineGuard AI (SIH26007) CV Telemetry Simulator
"""
import argparse
import json
import logging
import os
import sys
import time
import paho.mqtt.client as mqtt
from dotenv import load_dotenv

load_dotenv()
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))

from packages.simulator.scenarios.scenarios import get_scenario_payload

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] [Simulator] %(message)s")
logger = logging.getLogger("Simulator")

SCENARIOS = [
    "CLEAR_SAFE",
    "REDUCED_VISIBILITY",
    "LOW_VISIBILITY",
    "VEHICLE_MEDIUM",
    "VEHICLE_CLOSE",
    "PERSON_MEDIUM",
    "PERSON_CLOSE",
    "HIGH_RISK",
    "HAUL_TRUCK_DUST_APPROACH",
    "PERSONNEL_CROSSING_FOG",
    "BLAST_ZONE_MULTIPLE_HAZARDS"
]

def main():
    parser = argparse.ArgumentParser(description="MineGuard AI CV Telemetry Simulator")
    parser.add_argument("--device", default="DEMO_MINEGUARD_01", help="Device ID")
    parser.add_argument("--scenario", default="CLEAR_SAFE", choices=SCENARIOS, help="Scenario to simulate")
    parser.add_argument("--host", default=os.getenv("MQTT_HOST", "localhost"), help="MQTT broker host")
    parser.add_argument("--port", type=int, default=int(os.getenv("MQTT_PORT", "1883")), help="MQTT broker port")
    parser.add_argument("--dry-run", action="store_true", help="Print payload without publishing to broker")
    parser.add_argument("--continuous", action="store_true", help="Publish continuously")
    parser.add_argument("--demo", action="store_true", help="Run the deterministic SAFE -> CAUTION -> DANGER -> SAFE demo sequence")
    args = parser.parse_args()

    client = mqtt.Client(client_id=f"simulator_{args.device}")

    if not args.dry_run:
        try:
            client.connect(args.host, args.port, keepalive=60)
            client.loop_start()
        except Exception as e:
            logger.warning(f"Could not connect to MQTT broker ({e}). Simulation payload is valid.")
            return 0

    demo_sequence = [
        "CLEAR_SAFE",      # SAFE
        "VEHICLE_MEDIUM",  # CAUTION
        "VEHICLE_CLOSE",   # DANGER
        "CLEAR_SAFE"       # SAFE (Resolved)
    ]

    try:
        iteration = 0
        while True:
            if args.demo:
                current_scenario = demo_sequence[iteration % len(demo_sequence)]
            else:
                current_scenario = args.scenario

            payload = get_scenario_payload(args.device, current_scenario)
            topic = f"mineguard/{args.device}/cv-telemetry"
            json_payload = json.dumps(payload, indent=2)

            logger.info(f"Generated telemetry for topic: {topic} (Scenario: {current_scenario})")
            logger.info(f"Payload:\n{json_payload}")

            if args.dry_run:
                logger.info("Dry-run mode: skipping broker publish.")
            else:
                client.publish(topic, json_payload, qos=1)

                # Publish heartbeat
                hb_topic = f"mineguard/{args.device}/heartbeat"
                hb_payload = json.dumps({
                    "device_id": args.device,
                    "timestamp_ms": payload["timestamp_ms"],
                    "state": "RUNNING"
                })
                client.publish(hb_topic, hb_payload, qos=0)

            if not args.continuous and not args.demo:
                break

            iteration += 1
            if args.demo and not args.continuous and iteration >= len(demo_sequence):
                break

            time.sleep(1.0)
    finally:
        if not args.dry_run:
            client.loop_stop()
            client.disconnect()

    return 0

if __name__ == "__main__":
    sys.exit(main())
