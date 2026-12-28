with open("docs/ARCHITECTURE.md", "r") as f:
    content = f.read()

import re
new_db_layer = """
### Database Schema
* **devices**: Identity and current online status.
* **cv_telemetry_readings (P6C)**: Persists MineGuard AI JSON telemetry. Validates sequence_no monotonicity and retains objects_json strictly using SQLAlchemy.
* **telemetry_readings (Legacy)**: Obsolete mechanical telemetry for conveyor belts. Retained for backward compatibility during migration.
* **alerts**: Triggered risk states.
"""

content = re.sub(r'### Database Schema.*?(\n.*?)?(\n##|$)', new_db_layer + r'\2', content, flags=re.DOTALL)

with open("docs/ARCHITECTURE.md", "w") as f:
    f.write(content)
