import os
import glob

migrations = glob.glob('packages/backend/migrations/versions/7acb0a11*.py')
if migrations:
    file = migrations[0]
    with open(file, 'r') as f:
        content = f.read()

    new_up = """def upgrade() -> None:
    with op.batch_alter_table('cv_telemetry_readings', schema=None) as batch_op:
        batch_op.create_unique_constraint('uix_cv_telemetry_device_seq', ['device_id', 'sequence_no'])
"""
    new_down = """def downgrade() -> None:
    with op.batch_alter_table('cv_telemetry_readings', schema=None) as batch_op:
        batch_op.drop_constraint('uix_cv_telemetry_device_seq', type_='unique')
"""
    
    import re
    # find the definition of upgrade and replace everything until the end of the file
    content = re.sub(r'def upgrade\(\).*', new_up + '\n' + new_down, content, flags=re.DOTALL)

    with open(file, 'w') as f:
        f.write(content)
