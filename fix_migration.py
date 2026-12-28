import re

with open('packages/backend/migrations/versions/6b71f40b00be_add_cvtelemetryreading.py', 'r') as f:
    content = f.read()

# Extract only cv_telemetry_readings creation
def get_clean_upgrade():
    return """def upgrade() -> None:
    op.create_table('cv_telemetry_readings',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('device_id', sa.String(), nullable=False),
    sa.Column('timestamp_ms', sa.Integer(), nullable=False),
    sa.Column('ingested_at', sa.Float(), nullable=False),
    sa.Column('sequence_no', sa.Integer(), nullable=False),
    sa.Column('schema_version', sa.String(), nullable=False),
    sa.Column('pipeline_status', sa.String(), nullable=False),
    sa.Column('visibility_score', sa.Float(), nullable=True),
    sa.Column('visibility_state', sa.String(), nullable=True),
    sa.Column('risk_state', sa.String(), nullable=False),
    sa.Column('reason_codes', sa.JSON(), nullable=True),
    sa.Column('objects_json', sa.JSON(), nullable=True),
    sa.Column('error_detail', sa.String(), nullable=True),
    sa.ForeignKeyConstraint(['device_id'], ['devices.device_id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_cv_telemetry_device_seq', 'cv_telemetry_readings', ['device_id', 'sequence_no'], unique=False)
    op.create_index('idx_cv_telemetry_device_ts', 'cv_telemetry_readings', ['device_id', 'timestamp_ms'], unique=False)
"""

def get_clean_downgrade():
    return """def downgrade() -> None:
    op.drop_index('idx_cv_telemetry_device_ts', table_name='cv_telemetry_readings')
    op.drop_index('idx_cv_telemetry_device_seq', table_name='cv_telemetry_readings')
    op.drop_table('cv_telemetry_readings')
"""

upgrade_pattern = re.compile(r'def upgrade\(\) -> None:.*?def downgrade\(\) -> None:', re.DOTALL)
downgrade_pattern = re.compile(r'def downgrade\(\) -> None:.*', re.DOTALL)

content = upgrade_pattern.sub(get_clean_upgrade() + '\n\n' + get_clean_downgrade(), content)

with open('packages/backend/migrations/versions/6b71f40b00be_add_cvtelemetryreading.py', 'w') as f:
    f.write(content)
