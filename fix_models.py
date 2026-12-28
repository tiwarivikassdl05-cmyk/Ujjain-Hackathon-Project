with open("packages/backend/app/models/telemetry.py", "r") as f:
    content = f.read()

import re

# Add UniqueConstraint to imports if not there
if "UniqueConstraint" not in content:
    content = content.replace("from sqlalchemy import Column", "from sqlalchemy import Column, UniqueConstraint")

# Add the unique constraint to CVTelemetryReading
content = content.replace('Index("idx_cv_telemetry_device_seq", "device_id", "sequence_no"),', 
                          'Index("idx_cv_telemetry_device_seq", "device_id", "sequence_no"),\n        UniqueConstraint("device_id", "sequence_no", name="uix_cv_telemetry_device_seq"),')

with open("packages/backend/app/models/telemetry.py", "w") as f:
    f.write(content)
