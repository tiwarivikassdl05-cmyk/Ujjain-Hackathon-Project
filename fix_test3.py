with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "r") as f:
    content = f.read()
    
new_test = """def test_cv_alerts_generation(client: TestClient, auth_headers: dict, db_session: Session):
    d = Device(device_id="ALERT_DEV", name="A", registered_at=10)
    db_session.add(d)
    db_session.commit()
    dev_id = "ALERT_DEV"
"""

import re
content = re.sub(r'def test_cv_alerts_generation[^:]+:\n    dev_id = setup_devices\[1\]\n', new_test, content, flags=re.DOTALL)
with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "w") as f:
    f.write(content)
