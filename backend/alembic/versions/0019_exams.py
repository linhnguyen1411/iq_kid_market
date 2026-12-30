"""Add exam review (Ôn thi) tables: exams, exam_questions, exam_attempts, exam_answers.

Revision ID: 0019_exams
Revises: 0018_stage_story_lessons
Create Date: 2026-12-30
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0019_exams'
down_revision: Union[str, None] = '0018_stage_story_lessons'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if 'exams' not in tables:
        op.create_table(
            'exams',
            sa.Column('id', sa.String(length=80), primary_key=True),
            sa.Column('title', sa.String(length=200), nullable=False),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('subject', sa.String(length=50), nullable=True),
            sa.Column('grade', sa.Integer(), nullable=True),
            sa.Column('creator_id', sa.String(length=50), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('duration_minutes', sa.Integer(), nullable=False, server_default='25'),
            sa.Column('question_count', sa.Integer(), nullable=False, server_default='30'),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='published'),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
        )
        op.create_index('ix_exams_creator_id', 'exams', ['creator_id'])
        op.create_index('ix_exams_grade', 'exams', ['grade'])
        op.create_index('ix_exams_subject', 'exams', ['subject'])
        op.create_index('ix_exams_status', 'exams', ['status'])

    if 'exam_questions' not in tables:
        op.create_table(
            'exam_questions',
            sa.Column('id', sa.String(length=80), primary_key=True),
            sa.Column('exam_id', sa.String(length=80), sa.ForeignKey('exams.id', ondelete='CASCADE'), nullable=False),
            sa.Column('order_num', sa.Integer(), nullable=False),
            sa.Column('source', sa.String(length=20), nullable=False, server_default='manual'),
            sa.Column('bank_question_id', sa.String(length=80), sa.ForeignKey('questions.id', ondelete='SET NULL'), nullable=True),
            sa.Column('prompt', sa.Text(), nullable=False),
            sa.Column('options', sa.JSON(), nullable=False),
            sa.Column('answer_index', sa.Integer(), nullable=False),
            sa.Column('explanation', sa.Text(), nullable=True),
            sa.Column('points', sa.Integer(), nullable=False, server_default='1'),
            sa.UniqueConstraint('exam_id', 'order_num', name='uq_exam_question_order'),
        )
        op.create_index('ix_exam_questions_exam_id', 'exam_questions', ['exam_id'])
        op.create_index('ix_exam_questions_bank_question_id', 'exam_questions', ['bank_question_id'])

    if 'exam_attempts' not in tables:
        op.create_table(
            'exam_attempts',
            sa.Column('id', sa.String(length=80), primary_key=True),
            sa.Column('exam_id', sa.String(length=80), sa.ForeignKey('exams.id', ondelete='CASCADE'), nullable=False),
            sa.Column('activity_id', sa.String(length=50), sa.ForeignKey('classroom_activities.id', ondelete='SET NULL'), nullable=True),
            sa.Column('classroom_id', sa.String(length=50), sa.ForeignKey('classrooms.id', ondelete='SET NULL'), nullable=True),
            sa.Column('user_id', sa.String(length=50), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('display_name', sa.String(length=150), nullable=False),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='in_progress'),
            sa.Column('started_at', sa.DateTime(), nullable=False),
            sa.Column('expires_at', sa.DateTime(), nullable=False),
            sa.Column('submitted_at', sa.DateTime(), nullable=True),
            sa.Column('auto_submitted', sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column('question_count', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('correct_count', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('score', sa.Float(), nullable=False, server_default='0'),
            sa.Column('time_spent_sec', sa.Integer(), nullable=False, server_default='0'),
        )
        op.create_index('ix_exam_attempts_exam_id', 'exam_attempts', ['exam_id'])
        op.create_index('ix_exam_attempts_activity_id', 'exam_attempts', ['activity_id'])
        op.create_index('ix_exam_attempts_classroom_id', 'exam_attempts', ['classroom_id'])
        op.create_index('ix_exam_attempts_user_id', 'exam_attempts', ['user_id'])
        op.create_index('ix_exam_attempts_status', 'exam_attempts', ['status'])

    if 'exam_answers' not in tables:
        op.create_table(
            'exam_answers',
            sa.Column('id', sa.String(length=80), primary_key=True),
            sa.Column('attempt_id', sa.String(length=80), sa.ForeignKey('exam_attempts.id', ondelete='CASCADE'), nullable=False),
            sa.Column('exam_question_id', sa.String(length=80), sa.ForeignKey('exam_questions.id', ondelete='CASCADE'), nullable=False),
            sa.Column('selected_index', sa.Integer(), nullable=True),
            sa.Column('is_correct', sa.Boolean(), nullable=True),
            sa.Column('answered_at', sa.DateTime(), nullable=False),
            sa.UniqueConstraint('attempt_id', 'exam_question_id', name='uq_exam_answer'),
        )
        op.create_index('ix_exam_answers_attempt_id', 'exam_answers', ['attempt_id'])
        op.create_index('ix_exam_answers_exam_question_id', 'exam_answers', ['exam_question_id'])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())
    for name in ('exam_answers', 'exam_attempts', 'exam_questions', 'exams'):
        if name in tables:
            op.drop_table(name)
