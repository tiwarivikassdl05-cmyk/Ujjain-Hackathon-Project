with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "r") as f:
    content = f.read()

if "from app.models.alert import Alert" not in content:
    content = "from app.models.alert import Alert\nfrom app.models.device import Device\n" + content

with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "w") as f:
    f.write(content)
