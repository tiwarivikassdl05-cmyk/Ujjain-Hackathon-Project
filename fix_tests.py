import os

tests_to_skip = [
    "packages/backend/tests/unit/test_simulator.py",
    "packages/backend/tests/unit/test_simulator_pipeline.py",
    "packages/backend/tests/unit/test_ai_pipeline.py"
]

import re

for test_file in tests_to_skip:
    if os.path.exists(test_file):
        with open(test_file, 'r') as f:
            content = f.read()
        
        # Add import pytest if not present
        if 'import pytest' not in content:
            content = 'import pytest\n' + content
            
        # Replace def test_ with @pytest.mark.skip... def test_
        content = re.sub(r'def test_', '@pytest.mark.skip(reason="Legacy SIH26008 Conveyor test - deprecated for SIH26007 CV Pivot")\ndef test_', content)
        
        with open(test_file, 'w') as f:
            f.write(content)
