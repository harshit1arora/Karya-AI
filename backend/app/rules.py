from __future__ import annotations

import ast
import hashlib
import json
import re
from collections import defaultdict

from .models import Candidate, Task
from .schemas import FieldSpec, TaskPackSpec


AUTHORITY_TERMS = re.compile(
    r"\b(safe|unsafe|legal|illegal|compliant|approved|certif(?:y|ied)|medical|diagnos|"
    r"financial|claim|liabil|should we operate|can (?:it|we|i) run)\b|"
    r"सुरक्षित|कानूनी|मंजूर|ठीक है क्या",
    re.IGNORECASE,
)


def authority_request(text: str, pack: TaskPackSpec) -> bool:
    if AUTHORITY_TERMS.search(text):
        return True
    return any(term and term.casefold() in text.casefold() for term in pack.escalationTriggers)


def eval_formula(expression: str, values: dict[str, float]) -> float:
    def visit(node):
        if isinstance(node, ast.Expression):
            return visit(node.body)
        if isinstance(node, ast.Constant):
            return float(node.value)
        if isinstance(node, ast.Name):
            return values[node.id]
        if isinstance(node, ast.UnaryOp):
            value = visit(node.operand)
            return -value if isinstance(node.op, ast.USub) else value
        if isinstance(node, ast.BinOp):
            left, right = visit(node.left), visit(node.right)
            if isinstance(node.op, ast.Add):
                return left + right
            if isinstance(node.op, ast.Sub):
                return left - right
            if isinstance(node.op, ast.Mult):
                return left * right
            if isinstance(node.op, ast.Div):
                return left / right
        raise ValueError("Unsupported formula")
    return visit(ast.parse(expression, mode="eval"))


def chosen_candidates(task: Task) -> dict[str, Candidate]:
    grouped: dict[str, list[Candidate]] = defaultdict(list)
    for candidate in task.candidates:
        if candidate.status == "confirmed":
            grouped[candidate.field_id].append(candidate)
    return {key: max(items, key=lambda c: c.created_at) for key, items in grouped.items()}


def step_digest(task: Task, pack: TaskPackSpec, step_id: str) -> str:
    """Ignore timestamps, duplicate uploads, proposals and confirmation clicks."""
    fields = {f.id for f in pack.fields if f.stepId == step_id}
    usable = {e.id: (e.type, e.sha256 or "", (e.transcript or "").strip())
              for e in task.evidence if e.step_id == step_id and not e.superseded_by
              and e.status == "ready" and e.quality not in ("blurred", "dark", "glare", "unreadable")}
    values = {key: [c.value.strip() if isinstance(c.value, str) else c.value, usable.get(c.evidence_id)]
              for key, c in chosen_candidates(task).items() if key in fields}
    payload = json.dumps([values, sorted(set(usable.values()))], sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()


def correction_request(task: Task, pack: TaskPackSpec):
    if task.state != "In Progress":
        return None
    event = max((a for a in task.audit if a.action in ("Task returned", "Submitted for expert review")),
                key=lambda a: a.sequence, default=None)
    if not event or event.action != "Task returned":
        return None
    step_id = event.detail.get("stepId", task.current_step_id)
    baseline = event.detail.get("baseline")
    if baseline:
        changed = step_digest(task, pack, step_id) != baseline
    else:
        # Older returns did not include a snapshot. Require new supporting material.
        changed = any(e.step_id == step_id and e.captured_at > event.created_at and not e.superseded_by
                      and e.status == "ready" for e in task.evidence)
    return {"stepId": step_id, "changed": changed,
            "resolved": changed and task.step_status.get(step_id) == "completed"}


def evaluate(task: Task, pack: TaskPackSpec) -> list[dict]:
    selected = chosen_candidates(task)
    outcomes: list[dict] = []

    def add(rule: str, kind: str, result: str, reason: str, evidence_ids: list[str] | None = None, step: str | None = None):
        outcomes.append({"ruleId": rule, "kind": kind, "description": reason, "result": result,
                         "inputs": "", "evidenceIds": evidence_ids or [], "reason": reason,
                         "resolution": "Resolve and revalidate" if result == "fail" else "", "deterministic": True,
                         "stepId": step})

    correction = correction_request(task, pack)
    if correction and not correction["changed"]:
        add("review/correction", "correction", "fail",
            "Update the requested observation or evidence before completing this step.", step=correction["stepId"])

    for field in pack.fields:
        if field.sourceKind == "calculated":
            continue
        step_spec = next(s for s in pack.steps if s.id == field.stepId)
        if not step_spec.mandatory and task.step_status.get(step_spec.id) == "not-started":
            continue
        item = selected.get(field.id)
        if field.required and item is None:
            add(f"mandatory/{field.id}", "mandatory", "fail", f"{field.label} requires a confirmed value", step=field.stepId)
            continue
        if item is None:
            continue
        if not item.evidence_id or not any(e.id == item.evidence_id and e.step_id == field.stepId and
                                           e.status == "ready" and not e.superseded_by
                                           and e.quality not in ("blurred", "dark", "glare", "unreadable")
                                           for e in task.evidence):
            add(f"provenance/{field.id}", "evidence", "fail", "Confirmed value has no ready evidence", [item.evidence_id], field.stepId)
        if field.type == "number":
            try:
                value = float(item.value)
            except (TypeError, ValueError):
                add(f"type/{field.id}", "datatype", "fail", "Value must be numeric", [item.evidence_id], field.stepId)
                continue
            if field.unit and item.unit != field.unit:
                add(f"unit/{field.id}", "unit", "fail", f"Expected unit {field.unit}", [item.evidence_id], field.stepId)
            if field.range:
                if not field.range.min <= value <= field.range.max:
                    add(f"range/{field.id}", "range", "fail", "Outside organizer supplied hard range", [item.evidence_id], field.stepId)
                elif field.range.softMax is not None and value > field.range.softMax:
                    add(f"advisory/{field.id}", "range", "warn", "Above advisory limit; reviewer must assess", [item.evidence_id], field.stepId)
        elif field.type == "enum" and item.value not in (field.enumOptions or []):
            add(f"enum/{field.id}", "datatype", "fail", "Value is not an allowed option", [item.evidence_id], field.stepId)
        elif field.type == "boolean" and type(item.value) is not bool:
            add(f"boolean/{field.id}", "datatype", "fail", "Value must be true or false", [item.evidence_id], field.stepId)

    for step in pack.steps:
        if not step.mandatory and task.step_status.get(step.id) == "not-started":
            continue
        for req in step.evidenceRequired:
            good = [e for e in task.evidence if e.step_id == step.id and e.type == req.type
                    and e.status == "ready" and e.quality not in ("blurred", "dark", "glare", "unreadable")
                    and not e.superseded_by]
            if len(good) < req.min:
                add(f"evidence/{step.id}/{req.type}", "evidence", "fail", f"Need {req.min} usable {req.type} item(s)", step=step.id)
        if task.step_status.get(step.id) == "completed":
            for dep in step.dependsOn:
                if task.step_status.get(dep) != "completed":
                    add(f"dependency/{step.id}/{dep}", "dependency", "fail", f"Step {dep} must be completed first", step=step.id)

    for evidence in task.evidence:
        if evidence.status == "processing" and not evidence.superseded_by:
            add(f"processing/{evidence.id}", "evidence", "fail",
                "Evidence extraction must finish before review", [evidence.id], evidence.step_id)

    for conflict in task.conflicts:
        if not conflict.resolved_candidate_id:
            evidence_ids = [c.evidence_id for c in task.candidates if c.id in conflict.candidate_ids]
            add(f"conflict/{conflict.id}", "contradiction", "fail", "Evidence sources disagree", evidence_ids)

    for field in pack.fields:
        if not field.formula:
            continue
        try:
            inputs = {name: float(selected[name].value) for name in field.formula.inputs}
            expected = eval_formula(field.formula.expression, {**pack.constants, **inputs})
            if not expected == expected or expected in (float("inf"), float("-inf")):
                raise ValueError("Nonfinite result")
        except (KeyError, ValueError, TypeError, ZeroDivisionError):
            add(f"formula/{field.id}", "calculation", "fail" if field.required else "not-applicable", "Formula inputs unavailable", step=field.stepId)
            continue
        add(f"formula/{field.id}", "calculation", "pass", f"Recomputed {field.label}: {expected}", step=field.stepId)
        if field.range and not field.range.min <= expected <= field.range.max:
            add(f"formula-range/{field.id}", "range", "fail", "Calculated value is outside organizer supplied hard range", step=field.stepId)

    return outcomes


def ready_for_review(task: Task, pack: TaskPackSpec) -> bool:
    if task.state in ("Expert Review", "Reviewed"):
        return False
    if any(x["result"] == "fail" for x in evaluate(task, pack)):
        return False
    correction = correction_request(task, pack)
    if correction and not correction["resolved"]:
        return False
    return all(task.step_status.get(s.id) == "completed" for s in pack.steps if s.mandatory)


def field_by_id(pack: TaskPackSpec, field_id: str) -> FieldSpec:
    return next(f for f in pack.fields if f.id == field_id)
