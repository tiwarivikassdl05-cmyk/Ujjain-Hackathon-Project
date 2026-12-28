with open("packages/backend/app/api/v1/telemetry.py", "r") as f:
    content = f.read()

import re
# Extract the get_latest_cv_telemetry function
match = re.search(r'@router\.get\("/cv/latest"\).*?return \{.*?\}', content, re.DOTALL)
if match:
    func_code = match.group(0)
    # Remove from telemetry.py
    content = content.replace(func_code, "")
    with open("packages/backend/app/api/v1/telemetry.py", "w") as f:
        f.write(content)
        
    # Add to devices.py
    func_code = func_code.replace('@router.get("/cv/latest")', '@router.get("/{device_id}/cv/latest")')
    
    with open("packages/backend/app/api/v1/devices.py", "r") as f:
        dev_content = f.read()
    
    if "CVTelemetryReading" not in dev_content:
        dev_content = "from app.models.telemetry import CVTelemetryReading\n" + dev_content
    
    dev_content += "\n" + func_code + "\n"
    
    with open("packages/backend/app/api/v1/devices.py", "w") as f:
        f.write(dev_content)
