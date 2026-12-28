with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "r") as f:
    content = f.read()

content = content.replace('"sequence_no": 9001', '"sequence_no": 1')
content = content.replace('"sequence_no": 9002', '"sequence_no": 2')
content = content.replace('"sequence_no": 9003', '"sequence_no": 3')
content = content.replace('sequence_no": 9100 + seq', 'sequence_no": seq')

with open("packages/backend/tests/unit/test_cv_telemetry_api.py", "w") as f:
    f.write(content)
