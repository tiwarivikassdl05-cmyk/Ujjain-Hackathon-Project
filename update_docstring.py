with open("packages/cv_pipeline/cv_engine.py", "r") as f:
    content = f.read()

import re
content = re.sub(
    r'    Returns: visibility_score \(0.0 to 1.0\) and state \(CLEAR, REDUCED, LOW\).\n\s+',
    '    Returns: visibility_score (0.0 to 1.0) and state (CLEAR, REDUCED, LOW).\n    \n    The heuristic is designed to respond to reductions in contrast and edge structure associated with degraded visibility.\n    """\n',
    content
)

with open("packages/cv_pipeline/cv_engine.py", "w") as f:
    f.write(content)
