import glob
migrations = glob.glob('packages/backend/migrations/versions/7acb0a11*.py')
if migrations:
    file = migrations[0]
    with open(file, 'r') as f:
        content = f.read()

    new_up = """def upgrade() -> None:
    op.create_index('uix_cv_telemetry_device_seq', 'cv_telemetry_readings', ['device_id', 'sequence_no'], unique=True)
"""
    new_down = """def downgrade() -> None:
    op.drop_index('uix_cv_telemetry_device_seq', table_name='cv_telemetry_readings')
"""
    import re
    content = re.sub(r'def upgrade\(\).*', new_up + '\n' + new_down, content, flags=re.DOTALL)

    with open(file, 'w') as f:
        f.write(content)
