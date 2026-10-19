"""Add classroom, classroom_members, classroom_activities, activity_participants, and platform_settings tables.

Revision ID: 0012_classroom_and_activities
Revises: 0011_purchases_and_topup
Create Date: 2026-09-26
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0012_classroom_and_activities'
down_revision: Union[str, None] = '0011_purchases_and_topup'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    # 1. Thêm cột is_guest vào bảng users (nếu chưa có)
    user_columns = [c['name'] for c in insp.get_columns('users')]
    if 'is_guest' not in user_columns:
        op.add_column('users', sa.Column('is_guest', sa.Boolean(), nullable=False, server_default='false'))
        op.create_index('ix_users_is_guest', 'users', ['is_guest'])

    # 2. Tạo bảng classrooms
    if 'classrooms' not in tables:
        op.create_table(
            'classrooms',
            sa.Column('id', sa.String(length=50), nullable=False),
            sa.Column('teacher_id', sa.String(length=50), nullable=False),
            sa.Column('name', sa.String(length=150), nullable=False),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('grade', sa.Integer(), nullable=True),
            sa.Column('class_code', sa.String(length=10), nullable=False),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='active'),
            sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(['teacher_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('class_code', name='uq_classroom_class_code')
        )
        op.create_index('ix_classrooms_teacher_id', 'classrooms', ['teacher_id'])
        op.create_index('ix_classrooms_class_code', 'classrooms', ['class_code'])
        op.create_index('ix_classrooms_status', 'classrooms', ['status'])
        op.create_index('ix_classrooms_grade', 'classrooms', ['grade'])

    # 3. Tạo bảng classroom_members
    if 'classroom_members' not in tables:
        op.create_table(
            'classroom_members',
            sa.Column('id', sa.String(length=60), nullable=False),
            sa.Column('classroom_id', sa.String(length=50), nullable=False),
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('display_name', sa.String(length=150), nullable=False),
            sa.Column('joined_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='active'),
            sa.Column('join_method', sa.String(length=30), nullable=False, server_default='code'),
            sa.ForeignKeyConstraint(['classroom_id'], ['classrooms.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('classroom_id', 'user_id', name='uq_classroom_member')
        )
        op.create_index('ix_classroom_members_classroom_id', 'classroom_members', ['classroom_id'])
        op.create_index('ix_classroom_members_user_id', 'classroom_members', ['user_id'])

    # 4. Tạo bảng classroom_activities
    if 'classroom_activities' not in tables:
        op.create_table(
            'classroom_activities',
            sa.Column('id', sa.String(length=50), nullable=False),
            sa.Column('classroom_id', sa.String(length=50), nullable=False),
            sa.Column('teacher_id', sa.String(length=50), nullable=False),
            sa.Column('source_type', sa.String(length=30), nullable=False, server_default='game'),
            sa.Column('source_id', sa.String(length=80), nullable=False),
            sa.Column('snapshot_version_id', sa.String(length=80), nullable=True),
            sa.Column('title', sa.String(length=200), nullable=False),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='active'),
            sa.Column('activity_code', sa.String(length=12), nullable=False),
            sa.Column('allow_guest', sa.Boolean(), nullable=False, server_default='true'),
            sa.Column('leaderboard_enabled', sa.Boolean(), nullable=False, server_default='true'),
            sa.Column('max_attempts', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('start_at', sa.DateTime(), nullable=True),
            sa.Column('end_at', sa.DateTime(), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(['classroom_id'], ['classrooms.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['teacher_id'], ['users.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['snapshot_version_id'], ['game_versions.id'], ondelete='SET NULL'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('activity_code', name='uq_activity_code')
        )
        op.create_index('ix_classroom_activities_classroom_id', 'classroom_activities', ['classroom_id'])
        op.create_index('ix_classroom_activities_teacher_id', 'classroom_activities', ['teacher_id'])
        op.create_index('ix_classroom_activities_activity_code', 'classroom_activities', ['activity_code'])
        op.create_index('ix_classroom_activities_source_id', 'classroom_activities', ['source_id'])
        op.create_index('ix_classroom_activities_source_type', 'classroom_activities', ['source_type'])
        op.create_index('ix_classroom_activities_status', 'classroom_activities', ['status'])

    # 5. Tạo bảng activity_participants
    if 'activity_participants' not in tables:
        op.create_table(
            'activity_participants',
            sa.Column('id', sa.String(length=80), nullable=False),
            sa.Column('activity_id', sa.String(length=50), nullable=False),
            sa.Column('classroom_id', sa.String(length=50), nullable=False),
            sa.Column('user_id', sa.String(length=50), nullable=False),
            sa.Column('display_name', sa.String(length=150), nullable=False),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='joined'),
            sa.Column('score', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('attempt_count', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('first_attempt_at', sa.DateTime(), nullable=True),
            sa.Column('last_attempt_at', sa.DateTime(), nullable=True),
            sa.Column('completed_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['activity_id'], ['classroom_activities.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['classroom_id'], ['classrooms.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('activity_id', 'user_id', name='uq_activity_participant')
        )
        op.create_index('ix_activity_participants_activity_id', 'activity_participants', ['activity_id'])
        op.create_index('ix_activity_participants_classroom_id', 'activity_participants', ['classroom_id'])
        op.create_index('ix_activity_participants_user_id', 'activity_participants', ['user_id'])
        op.create_index('ix_activity_participants_status', 'activity_participants', ['status'])

    # 6. Thêm cột activity_id vào bảng attempts (nếu chưa có)
    attempt_columns = [c['name'] for c in insp.get_columns('attempts')]
    if 'activity_id' not in attempt_columns:
        op.add_column('attempts', sa.Column('activity_id', sa.String(length=50), nullable=True))
        op.create_foreign_key('fk_attempts_activity_id', 'attempts', 'classroom_activities', ['activity_id'], ['id'], ondelete='SET NULL')
        op.create_index('ix_attempts_activity_id', 'attempts', ['activity_id'])

    # 7. Tạo bảng platform_settings và nạp dữ liệu mặc định
    if 'platform_settings' not in tables:
        op.create_table(
            'platform_settings',
            sa.Column('key', sa.String(length=50), nullable=False),
            sa.Column('value', sa.String(length=255), nullable=False),
            sa.Column('description', sa.String(length=255), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True, server_default=sa.func.now()),
            sa.PrimaryKeyConstraint('key')
        )
        # Nạp cài đặt mặc định
        op.execute("""
            INSERT INTO platform_settings (key, value, description)
            VALUES 
                ('classroom_enabled', 'true', 'Cho phép tính năng Lớp học trực tuyến'),
                ('classroom_price_stars', '0', 'Chi phí mở lớp học (0 = miễn phí)'),
                ('classroom_max_students', '50', 'Số lượng học sinh tối đa mỗi lớp')
            ON CONFLICT (key) DO NOTHING;
        """)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = insp.get_table_names()

    # Drop platform_settings
    if 'platform_settings' in tables:
        op.drop_table('platform_settings')

    # Drop activity_id in attempts
    attempt_columns = [c['name'] for c in insp.get_columns('attempts')]
    if 'activity_id' in attempt_columns:
        op.drop_constraint('fk_attempts_activity_id', 'attempts', type_='foreignkey')
        op.drop_index('ix_attempts_activity_id', table_name='attempts')
        op.drop_column('attempts', 'activity_id')

    # Drop activity_participants
    if 'activity_participants' in tables:
        op.drop_index('ix_activity_participants_status', table_name='activity_participants')
        op.drop_index('ix_activity_participants_user_id', table_name='activity_participants')
        op.drop_index('ix_activity_participants_classroom_id', table_name='activity_participants')
        op.drop_index('ix_activity_participants_activity_id', table_name='activity_participants')
        op.drop_table('activity_participants')

    # Drop classroom_activities
    if 'classroom_activities' in tables:
        op.drop_index('ix_classroom_activities_status', table_name='classroom_activities')
        op.drop_index('ix_classroom_activities_source_type', table_name='classroom_activities')
        op.drop_index('ix_classroom_activities_source_id', table_name='classroom_activities')
        op.drop_index('ix_classroom_activities_activity_code', table_name='classroom_activities')
        op.drop_index('ix_classroom_activities_teacher_id', table_name='classroom_activities')
        op.drop_index('ix_classroom_activities_classroom_id', table_name='classroom_activities')
        op.drop_table('classroom_activities')

    # Drop classroom_members
    if 'classroom_members' in tables:
        op.drop_index('ix_classroom_members_user_id', table_name='classroom_members')
        op.drop_index('ix_classroom_members_classroom_id', table_name='classroom_members')
        op.drop_table('classroom_members')

    # Drop classrooms
    if 'classrooms' in tables:
        op.drop_index('ix_classrooms_grade', table_name='classrooms')
        op.drop_index('ix_classrooms_status', table_name='classrooms')
        op.drop_index('ix_classrooms_class_code', table_name='classrooms')
        op.drop_index('ix_classrooms_teacher_id', table_name='classrooms')
        op.drop_table('classrooms')

    # Drop is_guest in users
    user_columns = [c['name'] for c in insp.get_columns('users')]
    if 'is_guest' in user_columns:
        op.drop_index('ix_users_is_guest', table_name='users')
        op.drop_column('users', 'is_guest')
