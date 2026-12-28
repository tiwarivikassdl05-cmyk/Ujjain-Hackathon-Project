import re

with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "r") as f:
    content = f.read()

# Remove all those blindly inserted 999 payloads
bad_payload_pattern = r'    client\.post\(f"/api/v1/devices/\{dev_id\}/telemetry/cv-telemetry", json=\{"schema_version":"2\.0","device_id":dev_id,"timestamp_ms":0,"sequence_no":999,"pipeline_status":"HEALTHY","risk_state":"SAFE","vision":\{"visibility_score":1\.0,"visibility_state":"CLEAR","objects":\[\]\}\}, headers=auth_headers\)\n'
content = re.sub(bad_payload_pattern, '', content)

# I will give each test its own unique sequence base to avoid DB collisions
content = content.replace('"sequence_no": 1,', '"sequence_no": 1000,')
content = content.replace('"sequence_no": 2,', '"sequence_no": 1001,')
content = content.replace('"sequence_no": 3,', '"sequence_no": 1002,')
content = content.replace('"sequence_no": 10,', '"sequence_no": 1001,')

# In test_sequence_ordering:
content = content.replace('send(1).status_code == 202', 'send(1101).status_code == 202')
content = content.replace('send(2).status_code == 202', 'send(1102).status_code == 202')
content = content.replace('send(1).status_code == 409', 'send(1101).status_code == 409')
content = content.replace('send(2).status_code == 409', 'send(1102).status_code == 409')

# In test_failure_safety_rules:
content = content.replace('send("OFFLINE", "SAFE", 100)', 'send("OFFLINE", "SAFE", 1200)')
content = content.replace('send("DEGRADED", "SAFE", 101)', 'send("DEGRADED", "SAFE", 1201)')
content = content.replace('send("OFFLINE", "CAUTION", 102)', 'send("OFFLINE", "CAUTION", 1202)')
content = content.replace('send("DEGRADED", "CAUTION", 103)', 'send("DEGRADED", "CAUTION", 1203)')

# In test_risk_scenarios:
content = content.replace('200).status_code == 202', '1300).status_code == 202')
content = content.replace('201).status_code == 202', '1301).status_code == 202')
content = content.replace('202).status_code == 202', '1302).status_code == 202')

# In test_db_unique_constraint:
# Remove client requirement since it's just DB test, wait I already stripped the bad payload.
content = content.replace('sequence_no=1,\n', 'sequence_no=1400,\n')
content = content.replace('sequence_no=1,  # Duplicate sequence!', 'sequence_no=1400,')

# In test_get_latest_cv_telemetry:
content = content.replace('"sequence_no": 1000,', '"sequence_no": 1500,') # this will catch the 1->1000 replace
content = content.replace('"sequence_no": 1001,', '"sequence_no": 1501,')
content = content.replace('assert data["sequence_no"] == 9002', 'assert data["sequence_no"] == 1501')

# In test_cv_alerts_generation:
content = content.replace('sequence_no": seq', 'sequence_no": 1600 + seq')

with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "w") as f:
    f.write(content)
