"""
Device Adapter Service
Hardware Abstraction Boundary (ADR-010).
Connects to MQTT broker and ingests telemetry.
"""
import logging
import sys
import os
import time

# Ensure backend directory is in pythonpath to resolve 'app.*' imports from consumer.py
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

from packages.device_adapter.consumer import mqtt_consumer

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] [Adapter] %(message)s")
logger = logging.getLogger("DeviceAdapter")

def main():
    logger.info("Starting ConveyorGuard Device Adapter (P0 Foundation)...")
    mqtt_consumer.start()
    logger.info("Device Adapter initialized successfully.")

    try:
        while True:
            time.sleep(1.0)
    except KeyboardInterrupt:
        logger.info("Shutting down Device Adapter...")
    finally:
        mqtt_consumer.stop()
        logger.info("Device Adapter stopped.")

if __name__ == "__main__":
    main()
