"""Initial persistent task, evidence, review, and audit schema."""

from alembic import op
from sqlalchemy import text

from app.db import Base
from app import models  # noqa: F401

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    Base.metadata.create_all(bind)
    if bind.dialect.name == "postgresql":
        for table in Base.metadata.sorted_tables:
            op.execute(text(f'ALTER TABLE "{table.name}" ENABLE ROW LEVEL SECURITY'))
        op.execute(text("INSERT INTO storage.buckets (id, name, public) VALUES ('task-evidence', 'task-evidence', false) ON CONFLICT (id) DO NOTHING"))
        op.execute(text("""
            CREATE FUNCTION kaarya_prevent_update_delete() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'Immutable KAARYA record'; END $$
        """))
        for table in ("task_packs", "audit_events", "dossiers"):
            op.execute(text(f"CREATE TRIGGER {table}_immutable BEFORE UPDATE OR DELETE ON {table} "
                            "FOR EACH ROW EXECUTE FUNCTION kaarya_prevent_update_delete()"))


def downgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.execute(text("DROP FUNCTION IF EXISTS kaarya_prevent_update_delete() CASCADE"))
    Base.metadata.drop_all(op.get_bind())
