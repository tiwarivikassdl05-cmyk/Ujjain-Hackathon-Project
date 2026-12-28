"""initial schema with 8 core tables

Revision ID: 0001_initial_schema
Revises: 
Create Date: 2026-09-04 02:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. users
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('username', sa.String(), nullable=False),
        sa.Column('password_hash', sa.String(), nullable=False),
        sa.Column('role', sa.String(), server_default='operator', nullable=False),
        sa.Column('full_name', sa.String(), nullable=True),
        sa.Column('email', sa.String(), nullable=True),
        sa.Column('is_active', sa.Integer(), server_default='1', nullable=False),
        sa.Column('created_at', sa.Float(), nullable=False),
        sa.Column('last_login_at', sa.Float(), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_users_username', 'users', ['username'], unique=True)
    op.create_index('idx_users_email', 'users', ['email'], unique=True)

    # 2. devices
    op.create_table(
        'devices',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('device_id', sa.String(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('location', sa.String(), nullable=True),
        sa.Column('state', sa.String(), server_default='OFFLINE', nullable=False),
        sa.Column('firmware_version', sa.String(), nullable=True),
        sa.Column('last_seen_at', sa.Float(), nullable=True),
        sa.Column('online', sa.Integer(), server_default='0', nullable=False),
        sa.Column('health_score', sa.Float(), nullable=True),
        sa.Column('registered_at', sa.Float(), nullable=False),
        sa.Column('cfg_telemetry_interval_ms', sa.Integer(), server_default='1000', nullable=False),
        sa.Column('cfg_vibration_warn_rms', sa.Float(), server_default='1.5', nullable=False),
        sa.Column('cfg_vibration_crit_rms', sa.Float(), server_default='2.5', nullable=False),
        sa.Column('cfg_temperature_warn_c', sa.Float(), server_default='65.0', nullable=False),
        sa.Column('cfg_temperature_crit_c', sa.Float(), server_default='75.0', nullable=False),
        sa.Column('cfg_speed_min_ms', sa.Float(), server_default='0.5', nullable=False),
        sa.Column('cfg_speed_max_ms', sa.Float(), server_default='5.0', nullable=False),
        sa.Column('cfg_current_warn_a', sa.Float(), server_default='22.0', nullable=False),
        sa.Column('cfg_current_crit_a', sa.Float(), server_default='28.0', nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_devices_device_id', 'devices', ['device_id'], unique=True)
    op.create_index('idx_devices_state', 'devices', ['state'], unique=False)

    # 3. telemetry_readings
    op.create_table(
        'telemetry_readings',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('device_id', sa.String(), nullable=False),
        sa.Column('timestamp_ms', sa.Integer(), nullable=False),
        sa.Column('ingested_at', sa.Float(), nullable=False),
        sa.Column('sequence_no', sa.Integer(), nullable=True),
        sa.Column('vib_accel_x', sa.Float(), nullable=True),
        sa.Column('vib_accel_y', sa.Float(), nullable=True),
        sa.Column('vib_accel_z', sa.Float(), nullable=True),
        sa.Column('vib_rms', sa.Float(), nullable=True),
        sa.Column('temperature_c', sa.Float(), nullable=True),
        sa.Column('belt_speed_ms', sa.Float(), nullable=True),
        sa.Column('motor_current_a', sa.Float(), nullable=True),
        sa.Column('local_alert', sa.Integer(), server_default='0', nullable=False),
        sa.Column('relay_state', sa.String(), nullable=True),
        sa.Column('wifi_rssi', sa.Integer(), nullable=True),
        sa.Column('free_heap_bytes', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['device_id'], ['devices.device_id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_telemetry_device_ts', 'telemetry_readings', ['device_id', 'timestamp_ms'], unique=False)
    op.create_index('idx_telemetry_ts', 'telemetry_readings', ['timestamp_ms'], unique=False)

    # 4. device_status_history
    op.create_table(
        'device_status_history',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('device_id', sa.String(), nullable=False),
        sa.Column('old_state', sa.String(), nullable=True),
        sa.Column('new_state', sa.String(), nullable=False),
        sa.Column('reason', sa.String(), nullable=True),
        sa.Column('firmware_ver', sa.String(), nullable=True),
        sa.Column('recorded_at', sa.Float(), nullable=False),
        sa.ForeignKeyConstraint(['device_id'], ['devices.device_id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_status_device', 'device_status_history', ['device_id', 'recorded_at'], unique=False)

    # 5. alerts
    op.create_table(
        'alerts',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('alert_id', sa.String(), nullable=False),
        sa.Column('device_id', sa.String(), nullable=False),
        sa.Column('severity', sa.String(), nullable=False),
        sa.Column('type', sa.String(), nullable=False),
        sa.Column('message', sa.String(), nullable=False),
        sa.Column('sensor_snapshot', sa.String(), nullable=True),
        sa.Column('status', sa.String(), server_default='ACTIVE', nullable=False),
        sa.Column('created_at', sa.Float(), nullable=False),
        sa.Column('acknowledged_at', sa.Float(), nullable=True),
        sa.Column('acknowledged_by', sa.Integer(), nullable=True),
        sa.Column('acknowledged_note', sa.String(), nullable=True),
        sa.Column('resolved_at', sa.Float(), nullable=True),
        sa.ForeignKeyConstraint(['acknowledged_by'], ['users.id'], ),
        sa.ForeignKeyConstraint(['device_id'], ['devices.device_id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_alerts_alert_id', 'alerts', ['alert_id'], unique=True)
    op.create_index('idx_alerts_device_status', 'alerts', ['device_id', 'status'], unique=False)
    op.create_index('idx_alerts_severity_status', 'alerts', ['severity', 'status'], unique=False)
    op.create_index('idx_alerts_created', 'alerts', ['created_at'], unique=False)

    # 6. commands
    op.create_table(
        'commands',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('command_id', sa.String(), nullable=False),
        sa.Column('device_id', sa.String(), nullable=False),
        sa.Column('command', sa.String(), nullable=False),
        sa.Column('issued_by', sa.Integer(), nullable=True),
        sa.Column('reason', sa.String(), nullable=True),
        sa.Column('payload', sa.String(), nullable=True),
        sa.Column('status', sa.String(), server_default='SENT', nullable=False),
        sa.Column('issued_at', sa.Float(), nullable=False),
        sa.Column('delivered_at', sa.Float(), nullable=True),
        sa.ForeignKeyConstraint(['device_id'], ['devices.device_id'], ),
        sa.ForeignKeyConstraint(['issued_by'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_commands_command_id', 'commands', ['command_id'], unique=True)
    op.create_index('idx_commands_device', 'commands', ['device_id', 'issued_at'], unique=False)

    # 7. ai_predictions
    op.create_table(
        'ai_predictions',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('device_id', sa.String(), nullable=False),
        sa.Column('computed_at', sa.Float(), nullable=False),
        sa.Column('health_score', sa.Float(), nullable=True),
        sa.Column('anomaly_score', sa.Float(), nullable=True),
        sa.Column('joint_risk_index', sa.Float(), nullable=True),
        sa.Column('predicted_failure_at', sa.Float(), nullable=True),
        sa.Column('risk_level', sa.String(), nullable=True),
        sa.Column('model_version', sa.String(), nullable=True),
        sa.Column('feature_snapshot', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['device_id'], ['devices.device_id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_predictions_device', 'ai_predictions', ['device_id', 'computed_at'], unique=False)

    # 8. anomaly_events
    op.create_table(
        'anomaly_events',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('device_id', sa.String(), nullable=False),
        sa.Column('detected_at', sa.Float(), nullable=False),
        sa.Column('anomaly_score', sa.Float(), nullable=False),
        sa.Column('sensor_values', sa.String(), nullable=True),
        sa.Column('pattern_type', sa.String(), nullable=True),
        sa.Column('alert_id', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['alert_id'], ['alerts.alert_id'], ),
        sa.ForeignKeyConstraint(['device_id'], ['devices.device_id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('idx_anomaly_device', 'anomaly_events', ['device_id', 'detected_at'], unique=False)


def downgrade() -> None:
    op.drop_table('anomaly_events')
    op.drop_table('ai_predictions')
    op.drop_table('commands')
    op.drop_table('alerts')
    op.drop_table('device_status_history')
    op.drop_table('telemetry_readings')
    op.drop_table('devices')
    op.drop_table('users')
