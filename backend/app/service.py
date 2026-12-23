from __future__ import annotations

import hashlib
import base64
import json
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import storage
from .db import utcnow
from .models import AuditEvent, Candidate, Conflict, Dossier, Escalation, Evidence, Message, MutationReceipt, Profile, Review, Task, TaskPack
from .rules import eval_formula, evaluate, ready_for_review, correction_request
from .schemas import TaskPackSpec


def uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex}"


def iso(value) -> str | None:
    if value is None:
        return None
    return value.replace(tzinfo=value.tzinfo or timezone.utc).isoformat()


def pack_for(db: Session, task: Task) -> TaskPackSpec:
    row = db.get(TaskPack, (task.pack_id, task.pack_version))
    if not row:
        raise HTTPException(409, "Pinned task pack is unavailable")
    return TaskPackSpec.model_validate(row.spec)


def get_task(db: Session, task_id: str, user: Profile, *, write: bool = False) -> Task:
    query = select(Task).where(Task.id == task_id)
    if write:
        query = query.with_for_update()
    task = db.scalar(query)
    if not task:
        raise HTTPException(404, "Task not found")
    if user.role == "worker" and task.assignee_id != user.user_id:
        raise HTTPException(403, "Task is not assigned to this worker")
    if user.role == "reviewer" and task.reviewer_id != user.user_id:
        raise HTTPException(403, "Task is not assigned to this reviewer")
    if user.role not in ("worker", "reviewer", "admin"):
        raise HTTPException(403, "Task access denied")
    if write and task.state == "Reviewed":
        raise HTTPException(409, "Reviewed task is locked")
    if write and user.role == "worker" and task.state == "Expert Review":
        raise HTTPException(409, "Task is locked for expert review")
    return task


def mutation(db: Session, task: Task, user: Profile, key: str | None, version: int | None, payload: object) -> bool:
    if not key or version is None:
        raise HTTPException(428, "Idempotency-Key and If-Match task version are required")
    request_hash = hashlib.sha256(json.dumps(payload, sort_keys=True, default=str).encode()).hexdigest()
    receipt = db.scalar(select(MutationReceipt).where(
        MutationReceipt.task_id == task.id, MutationReceipt.actor_id == user.user_id, MutationReceipt.key == key
    ))
    if receipt:
        if receipt.request_hash != request_hash:
            raise HTTPException(409, "Idempotency key was used for a different request")
        return False
    if task.version != version:
        raise HTTPException(409, {"code": "stale_task", "currentVersion": task.version})
    db.add(MutationReceipt(task_id=task.id, actor_id=user.user_id, key=key,
                           request_hash=request_hash, task_version=task.version + 1))
    return True


def audit(db: Session, task: Task, actor: Profile | str, action: str, detail: dict) -> None:
    prior = db.scalar(select(AuditEvent).where(AuditEvent.task_id == task.id).order_by(AuditEvent.sequence.desc()))
    sequence = prior.sequence + 1 if prior else 1
    previous = prior.hash if prior else "0" * 64
    actor_id = actor.user_id if isinstance(actor, Profile) else actor
    role = actor.role if isinstance(actor, Profile) else "system"
    at = utcnow()
    canonical = json.dumps({"taskId": task.id, "sequence": sequence, "actor": actor_id, "role": role,
                            "action": action, "detail": detail, "at": iso(at)}, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256((previous + canonical).encode()).hexdigest()
    db.add(AuditEvent(id=uid("A"), task_id=task.id, sequence=sequence, actor_id=actor_id,
                      role=role, action=action, detail=detail, prev_hash=previous, hash=digest, created_at=at))
    db.flush()


def finish(db: Session, task: Task, *, increment: bool = True) -> None:
    if increment:
        task.version += 1
    task.updated_at = utcnow()
    db.commit()


def add_candidate(db: Session, task: Task, field_id: str, evidence: Evidence, value,
                  unit: str | None, confidence: float | None, source_kind: str,
                  matched_text: str | None = None, extractor: str | None = None,
                  tolerance: float = 0) -> Candidate:
    candidate = Candidate(id=uid("C"), task_id=task.id, field_id=field_id, evidence_id=evidence.id,
                          value=value, unit=unit, confidence=confidence, source_kind=source_kind,
                          matched_text=matched_text, extractor=extractor)
    prior = [c for c in task.candidates if c.field_id == field_id and c.status in ("proposed", "confirmed")]
    db.add(candidate)
    db.flush()
    for other in prior:
        if other.evidence_id == evidence.id:
            continue
        try:
            differs = abs(float(other.value) - float(value)) > tolerance
        except (ValueError, TypeError):
            differs = str(other.value).casefold() != str(value).casefold()
        if differs and not any(set(c.candidate_ids) == {other.id, candidate.id} for c in task.conflicts):
            db.add(Conflict(id=uid("CF"), task_id=task.id, field_id=field_id,
                            candidate_ids=[other.id, candidate.id]))
    db.flush()
    return candidate


def task_view(db: Session, task: Task, *, urls: bool = True) -> dict:
    pack = pack_for(db, task)
    candidates = sorted(task.candidates, key=lambda c: c.created_at)
    grouped: dict[str, list[Candidate]] = {}
    for c in candidates:
        grouped.setdefault(c.field_id, []).append(c)
    fields = {}
    for f in pack.fields:
        items = grouped.get(f.id, [])
        chosen = next((c for c in reversed(items) if c.status == "confirmed"), None)
        current = chosen or (items[-1] if items else None)
        open_conflict = any(c.field_id == f.id and not c.resolved_candidate_id for c in task.conflicts)
        fields[f.id] = {"fieldId": f.id, "value": current.value if current else None,
                        "unit": current.unit if current else f.unit,
                        "evidenceId": current.evidence_id if current else None,
                        "sourceKind": f.sourceKind, "confidence": current.confidence if current else None,
                        "state": "contradictory" if open_conflict else "confirmed" if chosen else "ai-extracted" if current else "missing",
                        "confirmedBy": "worker" if chosen else None,
                        "confirmedAt": iso(chosen.confirmed_at) if chosen else None,
                        "alternates": [{"value": c.value, "evidenceId": c.evidence_id, "unit": c.unit} for c in items if c != current]}
    for f in pack.fields:
        if not f.formula:
            continue
        try:
            source = {name: fields[name] for name in f.formula.inputs}
            if any(item["state"] != "confirmed" for item in source.values()):
                continue
            value = eval_formula(f.formula.expression, {**pack.constants, **{name: float(item["value"]) for name, item in source.items()}})
            fields[f.id] = {"fieldId": f.id, "value": value, "unit": f.unit,
                            "evidenceId": None, "sourceKind": "calculated", "confidence": None,
                            "state": "confirmed", "derivedFrom": [item["evidenceId"] for item in source.values()]}
        except (ValueError, KeyError, TypeError, ZeroDivisionError):
            pass
    evidence = []
    for e in sorted(task.evidence, key=lambda e: e.captured_at):
        url = None
        if urls and e.object_key and e.status == "ready":
            try:
                if storage.configured():
                    url = storage.signed_download(e.object_key)
                elif e.mime and (e.mime.startswith("image/") or e.mime.startswith("audio/")):
                    url = f"data:{e.mime};base64,{base64.b64encode(storage.get(e.object_key)).decode()}"
            except Exception:
                pass
        evidence.append({"id": e.id, "type": e.type, "label": e.label, "stepId": e.step_id,
                         "capturedAt": iso(e.captured_at), "dataUrl": url, "blobKey": e.object_key,
                         "mime": e.mime, "bytes": e.bytes, "quality": e.quality,
                         "qualityMetrics": e.quality_metrics, "service": e.service,
                         "version": e.version, "supersedes": e.supersedes, "supersededBy": e.superseded_by,
                         "extracted": e.extracted, "transcript": e.transcript,
                         "transcriptLang": e.transcript_lang, "notes": e.notes, "simulated": False,
                         "status": e.status, "providerStatus": e.provider_status, "sha256": e.sha256})
    conflicts = []
    by_id = {c.id: c for c in task.candidates}
    for c in task.conflicts:
        conflicts.append({"id": c.id, "fieldId": c.field_id,
                          "values": [{"value": by_id[x].value, "evidenceId": by_id[x].evidence_id,
                                      "unit": by_id[x].unit, "candidateId": x} for x in c.candidate_ids if x in by_id],
                          "detectedAt": iso(c.detected_at), "resolved": bool(c.resolved_candidate_id),
                          "resolutionEvidenceId": by_id[c.resolved_candidate_id].evidence_id if c.resolved_candidate_id in by_id else None,
                          "resolvedBy": "worker" if c.resolved_by else None})
    review = max(task.reviews, key=lambda r: r.created_at) if task.reviews else None
    reviewer = db.get(Profile, review.reviewer_id) if review else None
    return {"id": task.id, "code": task.code, "title": task.title, "packId": task.pack_id,
            "packVersion": task.pack_version, "site": task.site, "location": task.location,
            "priority": task.priority, "state": task.state, "assignee": db.get(Profile, task.assignee_id).display_name,
            "assigneeId": task.assignee_id, "reviewerId": task.reviewer_id,
            "createdAt": iso(task.created_at), "updatedAt": iso(task.updated_at),
            "dueAt": iso(task.due_at), "stepStatus": task.step_status, "currentStepId": task.current_step_id,
            "fields": fields, "evidence": evidence, "conflicts": conflicts,
            "escalations": [{"id": e.id, "reason": e.reason, "workerRequest": e.worker_request,
                             "relatedEvidenceIds": e.related_evidence_ids, "observedFacts": [], "unresolvedIssues": [],
                             "requiredQualification": e.required_qualification, "createdAt": iso(e.created_at),
                             "status": e.status, "reviewerRemarks": e.reviewer_remarks,
                             "reviewedBy": e.reviewed_by, "reviewedAt": iso(e.reviewed_at)} for e in task.escalations],
            "messages": [{"id": m.id, "role": m.role, "text": m.text, "lang": m.lang, "at": iso(m.created_at),
                          "stepId": m.step_id, "evidenceId": m.evidence_id, "kind": m.kind, "meta": m.meta} for m in task.messages],
            "audit": [{"id": a.id, "at": iso(a.created_at), "actor": a.actor_id, "role": a.role,
                       "action": a.action, "detail": json.dumps(a.detail), "hash": a.hash} for a in sorted(task.audit, key=lambda x: x.sequence)],
            "reviewer": {"name": reviewer.display_name if reviewer else None,
                         "qualification": reviewer.qualification if reviewer else None,
                         "remarks": review.remarks if review else None,
                         "conclusion": review.conclusion if review else None,
                         "signedAt": iso(review.created_at) if review and review.decision == "sign_off" else None},
            "readyForReview": ready_for_review(task, pack),
            "correction": correction_request(task, pack),
            "offlinePending": 0, "synthetic": task.synthetic, "version": task.version,
            "validation": evaluate(task, pack)}


def dossier_content(db: Session, task: Task) -> dict:
    view = task_view(db, task, urls=False)
    return {"schemaVersion": "1.0", "generatedAt": iso(utcnow()), "task": view,
            "auditHead": max(task.audit, key=lambda a: a.sequence).hash if task.audit else None}
