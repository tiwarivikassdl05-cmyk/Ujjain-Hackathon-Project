"""Add UniqueConstraint to CVTelemetryReading

Revision ID: 7acb0a1161b6
Revises: 6b71f40b00be
Create Date: 2026-09-04 04:32:46.544762

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7acb0a1161b6'
down_revision: Union[str, None] = '6b71f40b00be'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index('uix_cv_telemetry_device_seq', 'cv_telemetry_readings', ['device_id', 'sequence_no'], unique=True)

def downgrade() -> None:
    op.drop_index('uix_cv_telemetry_device_seq', table_name='cv_telemetry_readings')
