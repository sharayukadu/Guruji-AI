"""study material library + RAG chunks; conversations.material_id

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "study_materials",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("board", sa.String(length=40), nullable=False),
        sa.Column("class_level", sa.SmallInteger(), nullable=False),
        sa.Column("subject", sa.String(length=80), nullable=False),
        sa.Column("chapter", sa.String(length=160), nullable=False),
        sa.Column("pasted_text", sa.Text(), nullable=True),
        sa.Column("pdf_text", sa.Text(), nullable=True),
        sa.Column("pdf_filename", sa.String(length=200), nullable=True),
        sa.Column("pdf_page_count", sa.Integer(), nullable=True),
        sa.Column("char_count", sa.Integer(), nullable=False),
        sa.Column("chunk_count", sa.Integer(), nullable=False),
        sa.Column("embed_model", sa.String(length=40), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_study_user_updated", "study_materials", ["user_id", "updated_at"])
    op.create_index("ix_study_chapter_trgm", "study_materials", ["chapter"], postgresql_using="gin",
                    postgresql_ops={"chapter": "gin_trgm_ops"})
    op.create_table(
        "material_chunks",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("material_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("idx", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=5), nullable=False),
        sa.Column("page_start", sa.Integer(), nullable=True),
        sa.Column("page_end", sa.Integer(), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("embedding", postgresql.ARRAY(postgresql.REAL()), nullable=False),
        sa.ForeignKeyConstraint(["material_id"], ["study_materials.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_chunks_material_idx", "material_chunks", ["material_id", "idx"])
    op.add_column("conversations", sa.Column("material_id", sa.UUID(), nullable=True))
    op.create_index(op.f("ix_conversations_material_id"), "conversations", ["material_id"])
    op.create_foreign_key("fk_conversations_material", "conversations", "study_materials", ["material_id"], ["id"], ondelete="CASCADE")


def downgrade() -> None:
    op.drop_constraint("fk_conversations_material", "conversations", type_="foreignkey")
    op.drop_index(op.f("ix_conversations_material_id"), table_name="conversations")
    op.drop_column("conversations", "material_id")
    op.drop_index("ix_chunks_material_idx", table_name="material_chunks")
    op.drop_table("material_chunks")
    op.drop_index("ix_study_chapter_trgm", table_name="study_materials")
    op.drop_index("ix_study_user_updated", table_name="study_materials")
    op.drop_table("study_materials")
