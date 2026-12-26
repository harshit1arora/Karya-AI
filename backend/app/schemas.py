from __future__ import annotations

import ast
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class EvidenceRequirement(BaseModel):
    type: Literal["photo", "audio", "document", "form", "note"]
    label: str
    min: int = Field(ge=0)


class StepSpec(BaseModel):
    id: str
    order: int
    title: str
    titleHi: str = ""
    instruction: str = ""
    instructionHi: str = ""
    fieldIds: list[str]
    evidenceRequired: list[EvidenceRequirement] = Field(default_factory=list)
    dependsOn: list[str] = Field(default_factory=list)
    mandatory: bool = True


class RangeSpec(BaseModel):
    min: float
    max: float
    softMax: float | None = None

    @model_validator(mode="after")
    def ordered(self):
        if self.min > self.max or (self.softMax is not None and not self.min <= self.softMax <= self.max):
            raise ValueError("Range and advisory limit must be ordered")
        return self


class FormulaSpec(BaseModel):
    expression: str
    inputs: list[str]
    description: str = ""


class FieldSpec(BaseModel):
    id: str
    label: str
    labelHi: str = ""
    type: Literal["number", "text", "enum", "boolean"]
    unit: str | None = None
    required: bool = False
    stepId: str
    sourceKind: Literal["measured", "reported", "calculated", "suggested"] = "measured"
    range: RangeSpec | None = None
    enumOptions: list[str] | None = None
    formula: FormulaSpec | None = None
    authoritySensitive: bool = False
    help: str | None = None
    aliases: list[str] = Field(default_factory=list)
    conflictTolerance: float = Field(default=0, ge=0)


class CalculationSpec(BaseModel):
    id: str
    label: str
    expression: str
    inputs: list[str]
    description: str = ""


class TaskPackSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    version: str
    title: str
    subtitle: str = ""
    organizer: str = ""
    taskType: str = ""
    synthetic: bool = False
    steps: list[StepSpec]
    fields: list[FieldSpec]
    authorityBoundaries: list[str] = Field(default_factory=list)
    escalationTriggers: list[str] = Field(default_factory=list)
    calculations: list[CalculationSpec] = Field(default_factory=list)
    constants: dict[str, float] = Field(default_factory=dict)

    @model_validator(mode="after")
    def references(self):
        step_ids = [s.id for s in self.steps]
        field_ids = [f.id for f in self.fields]
        if len(step_ids) != len(set(step_ids)) or len(field_ids) != len(set(field_ids)):
            raise ValueError("Duplicate step or field ID")
        if not self.steps or len({s.order for s in self.steps}) != len(self.steps):
            raise ValueError("Steps need unique order values")
        for s in self.steps:
            if len(s.fieldIds) != len(set(s.fieldIds)):
                raise ValueError(f"Duplicate field in step {s.id}")
            if set(s.fieldIds) - set(field_ids) or set(s.dependsOn) - set(step_ids):
                raise ValueError(f"Unknown reference in step {s.id}")
            if any(next(f for f in self.fields if f.id == fid).stepId != s.id for fid in s.fieldIds):
                raise ValueError(f"Field assigned to wrong step in {s.id}")
        for f in self.fields:
            if f.stepId not in step_ids or f.id not in next(s for s in self.steps if s.id == f.stepId).fieldIds:
                raise ValueError(f"Field {f.id} must belong to a step")
            if f.sourceKind == "calculated" and not f.formula:
                raise ValueError(f"Calculated field {f.id} needs a formula")
            if f.type == "enum" and not f.enumOptions:
                raise ValueError(f"Enum field {f.id} needs allowed values")
            if f.formula:
                if set(f.formula.inputs) - set(field_ids):
                    raise ValueError(f"Unknown formula input for {f.id}")
                validate_expression(f.formula.expression, set(f.formula.inputs) | set(self.constants))
        for c in self.calculations:
            if set(c.inputs) - set(field_ids):
                raise ValueError(f"Unknown calculation input for {c.id}")
            validate_expression(c.expression, set(c.inputs) | set(self.constants))
        dependencies = {s.id: s.dependsOn for s in self.steps}
        visiting: set[str] = set()
        visited: set[str] = set()
        def visit(step_id: str):
            if step_id in visiting:
                raise ValueError("Checklist dependencies contain a cycle")
            if step_id in visited:
                return
            visiting.add(step_id)
            for dep in dependencies[step_id]:
                visit(dep)
            visiting.remove(step_id)
            visited.add(step_id)
        for step_id in dependencies:
            visit(step_id)
        return self


def validate_expression(expression: str, names: set[str]) -> None:
    tree = ast.parse(expression, mode="eval")
    for node in ast.walk(tree):
        if isinstance(node, (ast.Expression, ast.Load, ast.Add, ast.Sub, ast.Mult, ast.Div, ast.USub, ast.UAdd)):
            continue
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div)):
            continue
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            continue
        if isinstance(node, ast.Name) and node.id in names:
            continue
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            continue
        raise ValueError("Formula contains unsupported syntax or an unknown name")


class TaskCreate(BaseModel):
    code: str
    title: str
    packId: str
    packVersion: str
    assigneeId: str
    reviewerId: str
    site: str = ""
    location: str = ""
    priority: Literal["low", "normal", "high"] = "normal"


class TurnIn(BaseModel):
    text: str | None = None
    evidenceId: str | None = None
    lang: str = Field(default="hi-IN", pattern=r"^(?:[a-z]{2}-IN|unknown)$")
    noisy: bool = False
    character: Literal["Mira", "Arin"] | None = None


class CandidateIn(BaseModel):
    fieldId: str
    evidenceId: str
    value: str | float | bool
    unit: str | None = None


class CandidateChoice(BaseModel):
    candidateId: str


class EscalationIn(BaseModel):
    request: str
    reason: str = "Worker requested a qualified decision"
    qualification: str = "qualified reviewer"


class ReviewIn(BaseModel):
    decision: Literal["sign_off", "return"]
    stepId: str | None = None
    remarks: str
    conclusion: str | None = None


class UserRoleIn(BaseModel):
    role: Literal["worker", "reviewer", "admin"]
    qualification: str | None = Field(default=None, max_length=200)
