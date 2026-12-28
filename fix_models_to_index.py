with open("packages/backend/app/models/telemetry.py", "r") as f:
    content = f.read()

# Replace UniqueConstraint with unique=True index
content = content.replace('UniqueConstraint("device_id", "sequence_no", name="uix_cv_telemetry_device_seq")', 
                          'Index("uix_cv_telemetry_device_seq", "device_id", "sequence_no", unique=True)')

with open("packages/backend/app/models/telemetry.py", "w") as f:
    f.write(content)
