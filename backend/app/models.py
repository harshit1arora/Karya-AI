from __future__ import annotations

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, utcnow


class Profile(Base):
    __tablename__ = "profiles"
    user_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(160))
    verified_email: Mapped[str | None] = mapped_column(String(254))
    role: Mapped[str] = mapped_column(String(20), default="worker")
    qualification: Mapped[str | None] = mapped_column(String(200))


class TaskPack(Base):
    __tablename__ = "task_packs"
    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    version: Mapped[str] = mapped_column(String(80), primary_key=True)
    spec: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)


class Task(Base):
    __tablename__ = "tasks"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    code: Mapped[str] = mapped_column(String(100), unique=True)
    title: Mapped[str] = mapped_column(String(240))
    pack_id: Mapped[str] = mapped_column(String(120))
    pack_version: Mapped[str] = mapped_column(String(80))
    assignee_id: Mapped[str] = mapped_column(ForeignKey("profiles.user_id"))
    reviewer_id: Mapped[str] = mapped_column(ForeignKey("profiles.user_id"))
    site: Mapped[str] = mapped_column(String(200), default="")
    location: Mapped[str] = mapped_column(String(200), default="")
    priority: Mapped[str] = mapped_column(String(20), default="normal")
    state: Mapped[str] = mapped_column(String(40), default="Assigned")
    current_step_id: Mapped[str] = mapped_column(String(120))
    step_status: Mapped[dict] = mapped_column(JSON, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=1)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    due_at: Mapped[object | None] = mapped_column(DateTime(timezone=True))
    evidence: Mapped[list[Evidence]] = relationship(back_populates="task", cascade="all, delete-orphan")
    candidates: Mapped[list[Candidate]] = relationship(back_populates="task", cascade="all, delete-orphan")
    conflicts: Mapped[list[Conflict]] = relationship(back_populates="task", cascade="all, delete-orphan")
    escalations: Mapped[list[Escalation]] = relationship(back_populates="task", cascade="all, delete-orphan")
    messages: Mapped[list[Message]] = relationship(back_populates="task", cascade="all, delete-orphan")
    reviews: Mapped[list[Review]] = relationship(back_populates="task", cascade="all, delete-orphan")
    audit: Mapped[list[AuditEvent]] = relationship(back_populates="task", cascade="all, delete-orphan")


class Evidence(Base):
    __tablename__ = "evidence"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    step_id: Mapped[str] = mapped_column(String(120))
    type: Mapped[str] = mapped_column(String(20))
    label: Mapped[str] = mapped_column(String(240))
    object_key: Mapped[str | None] = mapped_column(String(500))
    mime: Mapped[str | None] = mapped_column(String(120))
    bytes: Mapped[int | None] = mapped_column(Integer)
    sha256: Mapped[str | None] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(30), default="pending")
    quality: Mapped[str] = mapped_column(String(30), default="unchecked")
    quality_metrics: Mapped[dict | None] = mapped_column(JSON)
    transcript: Mapped[str | None] = mapped_column(Text)
    transcript_lang: Mapped[str | None] = mapped_column(String(30))
    extracted: Mapped[list] = mapped_column(JSON, default=list)
    service: Mapped[str] = mapped_column(String(50), default="worker-entry")
    provider_job_id: Mapped[str | None] = mapped_column(String(150))
    provider_status: Mapped[str | None] = mapped_column(String(40))
    version: Mapped[int] = mapped_column(Integer, default=1)
    supersedes: Mapped[str | None] = mapped_column(String(100))
    superseded_by: Mapped[str | None] = mapped_column(String(100))
    notes: Mapped[str | None] = mapped_column(Text)
    captured_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    task: Mapped[Task] = relationship(back_populates="evidence")


class Candidate(Base):
    __tablename__ = "field_candidates"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    field_id: Mapped[str] = mapped_column(String(120))
    evidence_id: Mapped[str] = mapped_column(ForeignKey("evidence.id"))
    value: Mapped[object] = mapped_column(JSON)
    unit: Mapped[str | None] = mapped_column(String(60))
    confidence: Mapped[float | None]
    source_kind: Mapped[str] = mapped_column(String(30), default="measured")
    status: Mapped[str] = mapped_column(String(30), default="proposed")
    confirmed_by: Mapped[str | None] = mapped_column(String(128))
    confirmed_at: Mapped[object | None] = mapped_column(DateTime(timezone=True))
    matched_text: Mapped[str | None] = mapped_column(Text)
    extractor: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    task: Mapped[Task] = relationship(back_populates="candidates")


class Conflict(Base):
    __tablename__ = "conflicts"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    field_id: Mapped[str] = mapped_column(String(120))
    candidate_ids: Mapped[list] = mapped_column(JSON)
    resolved_candidate_id: Mapped[str | None] = mapped_column(String(100))
    resolved_by: Mapped[str | None] = mapped_column(String(128))
    detected_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    resolved_at: Mapped[object | None] = mapped_column(DateTime(timezone=True))
    task: Mapped[Task] = relationship(back_populates="conflicts")


class Escalation(Base):
    __tablename__ = "escalations"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    reason: Mapped[str] = mapped_column(Text)
    worker_request: Mapped[str] = mapped_column(Text)
    required_qualification: Mapped[str] = mapped_column(String(160), default="qualified reviewer")
    related_evidence_ids: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(30), default="open")
    reviewer_remarks: Mapped[str | None] = mapped_column(Text)
    reviewed_by: Mapped[str | None] = mapped_column(String(128))
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    reviewed_at: Mapped[object | None] = mapped_column(DateTime(timezone=True))
    task: Mapped[Task] = relationship(back_populates="escalations")


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    role: Mapped[str] = mapped_column(String(30))
    text: Mapped[str] = mapped_column(Text)
    lang: Mapped[str | None] = mapped_column(String(30))
    step_id: Mapped[str | None] = mapped_column(String(120))
    evidence_id: Mapped[str | None] = mapped_column(String(100))
    kind: Mapped[str | None] = mapped_column(String(30))
    meta: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    task: Mapped[Task] = relationship(back_populates="messages")


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    reviewer_id: Mapped[str] = mapped_column(ForeignKey("profiles.user_id"))
    decision: Mapped[str] = mapped_column(String(30))
    conclusion: Mapped[str | None] = mapped_column(Text)
    remarks: Mapped[str] = mapped_column(Text)
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    task: Mapped[Task] = relationship(back_populates="reviews")


class AuditEvent(Base):
    __tablename__ = "audit_events"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    sequence: Mapped[int] = mapped_column(Integer)
    actor_id: Mapped[str] = mapped_column(String(128))
    role: Mapped[str] = mapped_column(String(30))
    action: Mapped[str] = mapped_column(String(120))
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    prev_hash: Mapped[str] = mapped_column(String(64))
    hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)
    task: Mapped[Task] = relationship(back_populates="audit")
    __table_args__ = (UniqueConstraint("task_id", "sequence"),)


class Dossier(Base):
    __tablename__ = "dossiers"
    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    task_version: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(30))
    content: Mapped[dict] = mapped_column(JSON)
    pdf_object_key: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[object] = mapped_column(DateTime(timezone=True), default=utcnow)


class MutationReceipt(Base):
    __tablename__ = "mutation_receipts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"))
    actor_id: Mapped[str] = mapped_column(String(128))
    key: Mapped[str] = mapped_column(String(100))
    request_hash: Mapped[str] = mapped_column(String(64))
    task_version: Mapped[int] = mapped_column(Integer)
    __table_args__ = (UniqueConstraint("task_id", "actor_id", "key"),)
