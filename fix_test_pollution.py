with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "r") as f:
    content = f.read()

import re
content = content.replace('dev_id = setup_devices[0]', 'dev_id = setup_devices[0]\n    client.post(f"/api/v1/devices/{dev_id}/telemetry/cv-telemetry", json={"schema_version":"2.0","device_id":dev_id,"timestamp_ms":0,"sequence_no":999,"pipeline_status":"HEALTHY","risk_state":"SAFE","vision":{"visibility_score":1.0,"visibility_state":"CLEAR","objects":[]}}, headers=auth_headers)')
# wait, actually let's just make the sequence numbers huge
content = content.replace('"sequence_no": 1,', '"sequence_no": 9001,').replace('"sequence_no": 2,', '"sequence_no": 9002,')

with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "w") as f:
    f.write(content)
