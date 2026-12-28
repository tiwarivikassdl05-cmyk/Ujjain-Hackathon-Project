with open("packages/device_adapter/consumer.py", "r") as f:
    lines = f.read().splitlines()

new_lines = []
for line in lines:
    if line.startswith("mqtt_consumer = MQTTConsumer()"):
        new_lines.extend([
            "    def handle_cv_telemetry(self, db, topic_device_id, payload):",
            "        schema = CVTelemetrySchema(**payload)",
            "        if schema.device_id != topic_device_id:",
            '            raise ValueError(f"CV Telemetry topic device_id {topic_device_id} != payload device_id {schema.device_id}")',
            "        ingest_cv_telemetry_payload(db, schema)",
            ""
        ])
    new_lines.append(line)

with open("packages/device_adapter/consumer.py", "w") as f:
    f.write("\n".join(new_lines) + "\n")
