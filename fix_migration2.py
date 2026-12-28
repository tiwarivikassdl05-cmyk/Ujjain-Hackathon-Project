import re

with open('packages/backend/migrations/versions/7acb0a1161b6_add_uniqueconstraint_to_.py', 'r') as f:
    content = f.read()

def get_clean_upgrade():
    return """def upgrade() -> None:
    with op.batch_alter_table('cv_telemetry_readings', schema=None) as batch_op:
        batch_op.create_unique_constraint('uix_cv_telemetry_device_seq', ['device_id', 'sequence_no'])
"""

def get_clean_downgrade():
    return """def downgrade() -> None:
    with op.batch_alter_table('cv_telemetry_readings', schema=None) as batch_op:
        batch_op.drop_constraint('uix_cv_telemetry_device_seq', type_='unique')
"""

upgrade_pattern = re.compile(r'def upgrade\(\) -> None:.*?def downgrade\(\) -> None:', re.DOTALL)
downgrade_pattern = re.compile(r'def downgrade\(\) -> None:.*', re.DOTALL)

content = upgrade_pattern.sub(get_clean_upgrade() + '\n\n' + get_clean_downgrade(), content)

with open('packages/backend/migrations/versions/7acb0a1161b6_add_uniqueconstraint_to_.py', 'w') as f:
    f.write(content)
