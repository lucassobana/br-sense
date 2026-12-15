"""add push_subscriptions and notification_logs tables

Revision ID: f2a3b4c5d6e7
Revises: e1f2a3b4c5d6
Create Date: 2026-11-30 15:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f2a3b4c5d6e7'
down_revision: Union[str, Sequence[str], None] = 'e1f2a3b4c5d6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'push_subscriptions' not in tables:
        op.create_table(
            'push_subscriptions',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=False),
            sa.Column('endpoint', sa.Text(), nullable=False),
            sa.Column('p256dh', sa.String(length=255), nullable=False),
            sa.Column('auth', sa.String(length=255), nullable=False),
            sa.Column('user_agent', sa.String(length=255), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index(op.f('ix_push_subscriptions_id'), 'push_subscriptions', ['id'], unique=False)
        op.create_index(op.f('ix_push_subscriptions_user_id'), 'push_subscriptions', ['user_id'], unique=False)
        op.create_index(op.f('ix_push_subscriptions_endpoint'), 'push_subscriptions', ['endpoint'], unique=True)

    if 'notification_logs' not in tables:
        op.create_table(
            'notification_logs',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('notification_type', sa.String(length=50), nullable=False),
            sa.Column('target_id', sa.String(length=100), nullable=True),
            sa.Column('title', sa.String(length=200), nullable=False),
            sa.Column('body', sa.Text(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=True),
            sa.Column('extra_data', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL'),
            sa.PrimaryKeyConstraint('id'),
        )
        op.create_index(op.f('ix_notification_logs_id'), 'notification_logs', ['id'], unique=False)
        op.create_index(op.f('ix_notification_logs_notification_type'), 'notification_logs', ['notification_type'], unique=False)
        op.create_index(op.f('ix_notification_logs_target_id'), 'notification_logs', ['target_id'], unique=False)
        op.create_index(op.f('ix_notification_logs_user_id'), 'notification_logs', ['user_id'], unique=False)
        op.create_index('ix_notification_type_target_time', 'notification_logs', ['notification_type', 'target_id', 'created_at'], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if 'notification_logs' in tables:
        op.drop_index('ix_notification_type_target_time', table_name='notification_logs')
        op.drop_index(op.f('ix_notification_logs_user_id'), table_name='notification_logs')
        op.drop_index(op.f('ix_notification_logs_target_id'), table_name='notification_logs')
        op.drop_index(op.f('ix_notification_logs_notification_type'), table_name='notification_logs')
        op.drop_index(op.f('ix_notification_logs_id'), table_name='notification_logs')
        op.drop_table('notification_logs')

    if 'push_subscriptions' in tables:
        op.drop_index(op.f('ix_push_subscriptions_endpoint'), table_name='push_subscriptions')
        op.drop_index(op.f('ix_push_subscriptions_user_id'), table_name='push_subscriptions')
        op.drop_index(op.f('ix_push_subscriptions_id'), table_name='push_subscriptions')
        op.drop_table('push_subscriptions')
