import {inspect,organizerPack} from "./organizer";
import { TASK_PACK, getPack, SOFT_TEMP_LIMIT_C, SOFT_VIBRATION_LIMIT } from "./taskpack";
import type {
  Conflict,
  FieldSpec,
  FieldValue,
  RuleOutcome,
  Task,
  TaskPack,
} from "./types";

// ---------------------------------------------------------------------------
// Deterministic rules engine.
// NOTHING here is decided by a language model: every check is plain arithmetic
// and set logic, so a failed mandatory rule can never be talked out of the way.
// ---------------------------------------------------------------------------

export const CONTRADICTION_TOLERANCE: Record<string, number> = {
  motor_temperature: 2, // °C
  supply_voltage: 5, // V
  vibration: 0.5, // mm/s
  run_hours: 5, // h
};

function num(v: FieldValue | undefined): number | null {
  if (!v || v.value === null || v.value === "") return null;
  const n = typeof v.value === "number" ? v.value : (String(v.value).trim()?Number(v.value):NaN);
  return Number.isFinite(n) ? n : null;
}

function has(v: FieldValue | undefined): boolean {
  return !!v && v.value !== null && v.value !== "";
}

function isMissing(v: FieldValue | undefined): boolean {
  return !has(v) && (!v || v.state !== "not-applicable");
}

/** Recompute a supplied formula from its inputs — never trust the stored value. */
export function recompute(field: FieldSpec, fields: Record<string, FieldValue>): number | null {
  if (!field.formula) return null;
  const inputs: Record<string, number> = {};
  for (const key of field.formula.inputs) {
    const n = num(fields[key]);
    if (n === null) return null;
    inputs[key] = n;
  }
  if (field.id === "remaining_service_hours") {
    return 2000 - (inputs.run_hours ?? 0);
  }
  if (field.id === "temperature_margin") {
    return SOFT_TEMP_LIMIT_C - (inputs.motor_temperature ?? 0);
  }
  return null;
}

export function detectConflicts(task: Task, pack: TaskPack = getPack(task.packId)): Conflict[] {
  const found: Conflict[] = [];
  for (const spec of pack.fields) {
    const f = task.fields[spec.id];
    if (!f || !has(f) || !f.alternates?.length) continue;
    const tol = CONTRADICTION_TOLERANCE[spec.id];
    if (tol === undefined) continue;
    const primary = num(f);
    if (primary === null) continue;
    for (const alt of f.alternates) {
      const altNum = Number(alt.value);
      if (!Number.isFinite(altNum)) continue;
      if (Math.abs(primary - altNum) > tol) {
        found.push({
          id: `CF-${spec.id}-${alt.evidenceId}`,
          fieldId: spec.id,
          values: [
            { value: primary, evidenceId: f.evidenceId ?? "unknown", unit: f.unit },
            { value: altNum, evidenceId: alt.evidenceId, unit: alt.unit },
          ],
          detectedAt: new Date().toISOString(),
          resolved: false,
        });
      }
    }
  }
  return found;
}

export function evaluateRules(task: Task, pack: TaskPack = getPack(task.packId)): RuleOutcome[] {
  const configured=organizerPack(pack.id);
  if(configured)return inspect(configured,task).outcomes;
  const out: RuleOutcome[] = [];
  const fields = task.fields;

  // ---- R-01 mandatory fields -------------------------------------------
  for (const spec of pack.fields.filter((f) => f.required)) {
    const v = fields[spec.id];
    if (spec.sourceKind === "calculated") continue; // handled by R-06
    if (isMissing(v)) {
      out.push({
        ruleId: `R-01/${spec.id}`,
        kind: "mandatory",
        description: `Mandatory field "${spec.label}" must be recorded.`,
        result: "fail",
        inputs: "—",
        evidenceIds: [],
        reason: `No value recorded for ${spec.label}. The field is left null — it is never auto-filled.`,
        resolution: `Ask the worker for ${spec.label} (${spec.stepId}).`,
        deterministic: true,
        stepId: spec.stepId,
      });
    }
  }

  // ---- R-02 required evidence per step ---------------------------------
  for (const step of pack.steps) {
    for (const req of step.evidenceRequired) {
      const items = task.evidence.filter(
        (e) => e.stepId === step.id && e.type === req.type && !e.supersededBy,
      );
      if (items.length < req.min) {
        out.push({
          ruleId: `R-02/${step.id}/${req.label}`,
          kind: "evidence",
          description: `Step ${step.id} requires ${req.min} × ${req.type} (${req.label}).`,
          result: "fail",
          inputs: `${items.length} captured`,
          evidenceIds: items.map((i) => i.id),
          reason: `Only ${items.length} of ${req.min} required ${req.type} item(s) present.`,
          resolution: `Capture ${req.label} before continuing.`,
          deterministic: true,
          stepId: step.id,
        });
      }
      const bad = items.filter((e) => e.quality === "blurred" || e.quality === "dark" || e.quality === "unreadable");
      if (bad.length) {
        out.push({
          ruleId: `R-02Q/${step.id}/${req.label}`,
          kind: "evidence",
          description: `Required evidence must be legible (${req.label}).`,
          result: "fail",
          inputs: bad.map((b) => `${b.id}: ${b.quality}`).join(", "),
          evidenceIds: bad.map((b) => b.id),
          reason: `Quality check failed on ${bad.length} item(s): ${bad
            .map((b) => b.quality)
            .join(", ")}.`,
          resolution: "Retake the evidence. The original is preserved, not overwritten.",
          deterministic: true,
          stepId: step.id,
        });
      }
    }
  }

  // ---- R-03 datatype + R-04 unit + R-05 range --------------------------
  for (const spec of pack.fields) {
    const v = fields[spec.id];
    if (!has(v)) continue;

    if (spec.type === "number") {
      const n = num(v);
      if (n === null) {
        out.push({
          ruleId: `R-03/${spec.id}`,
          kind: "datatype",
          description: `"${spec.label}" must be numeric.`,
          result: "fail",
          inputs: String(v.value),
          evidenceIds: v.evidenceId ? [v.evidenceId] : [],
          reason: "Value cannot be parsed as a number.",
          resolution: "Re-ask the worker and re-capture the reading.",
          deterministic: true,
          stepId: spec.stepId,
        });
        continue;
      }
      if (spec.unit && spec.unit !== v.unit) {
        out.push({
          ruleId: `R-04/${spec.id}`,
          kind: "unit",
          description: `"${spec.label}" must be recorded in ${spec.unit}.`,
          result: "fail",
          inputs: `${n} ${v.unit}`,
          evidenceIds: v.evidenceId ? [v.evidenceId] : [],
          reason: `Recorded unit ${v.unit} does not match the pack unit ${spec.unit}.`,
          resolution: "Ask the worker to repeat the value with the correct unit.",
          deterministic: true,
          stepId: spec.stepId,
        });
      }
      if (spec.range) {
        const { min, max, softMax } = spec.range;
        if (n < min || n > max) {
          out.push({
            ruleId: `R-05/${spec.id}`,
            kind: "range",
            description: `"${spec.label}" must fall between ${min} and ${max} ${spec.unit ?? ""}.`,
            result: "fail",
            inputs: `${n} ${v.unit ?? ""}`,
            evidenceIds: v.evidenceId ? [v.evidenceId] : [],
            reason: `Value ${n} is outside the organizer-supplied hard range.`,
            resolution: "Treat as a likely transcription error: re-confirm with the worker.",
            deterministic: true,
            stepId: spec.stepId,
          });
        } else if (softMax !== undefined && n > softMax) {
          out.push({
            ruleId: `R-05W/${spec.id}`,
            kind: "range",
            description: `"${spec.label}" is above the advisory soft limit (${softMax} ${spec.unit ?? ""}).`,
            result: "warn",
            inputs: `${n} ${v.unit ?? ""}`,
            evidenceIds: v.evidenceId ? [v.evidenceId] : [],
            reason: `Measured ${n} exceeds the advisory ${softMax}. This is a flag for the reviewer — the copilot does not judge whether it is safe.`,
            resolution: "Keep the observation and escalate for professional assessment.",
            deterministic: true,
            stepId: spec.stepId,
          });
        }
      }
    }
  }

  // ---- R-06 calculation verification -----------------------------------
  for (const spec of pack.fields.filter((f) => f.sourceKind === "calculated")) {
    const stored = num(fields[spec.id]);
    const expected = recompute(spec, fields);
    if (expected === null) {
      out.push({
        ruleId: `R-06/${spec.id}`,
        kind: "calculation",
        description: `"${spec.label}" cannot be computed: inputs missing.`,
        result: spec.required ? "fail" : "not-applicable",
        inputs: spec.formula?.inputs.join(", ") ?? "—",
        evidenceIds: [],
        reason: "One or more formula inputs are missing, so the result is withheld rather than guessed.",
        resolution: "Complete the input fields, then re-run validation.",
        deterministic: true,
        stepId: spec.stepId,
      });
    } else if (stored !== null && Math.abs(stored - expected) > 0.01) {
      out.push({
        ruleId: `R-06/${spec.id}`,
        kind: "calculation",
        description: `"${spec.label}" must equal ${expected} ${spec.unit ?? ""}.`,
        result: "fail",
        inputs: `stored ${stored} vs recomputed ${expected}`,
        evidenceIds: [],
        reason: "Stored value disagrees with the organizer formula.",
        resolution: "Recompute from source values; the formula result always wins.",
        deterministic: true,
        stepId: spec.stepId,
      });
    } else {
      out.push({
        ruleId: `R-06/${spec.id}`,
        kind: "calculation",
        description: `"${spec.label}" = ${spec.formula?.expression}`,
        result: "pass",
        inputs: spec.formula?.inputs.join(", ") ?? "—",
        evidenceIds: [],
        reason: `Recomputed ${expected} ${spec.unit ?? ""} matches the stored value.`,
        resolution: "—",
        deterministic: true,
        stepId: spec.stepId,
      });
    }
  }

  // ---- R-07 contradictions across evidence -----------------------------
  for (const c of task.conflicts.filter((x) => !x.resolved)) {
    const spec = pack.fields.find((f) => f.id === c.fieldId);
    out.push({
      ruleId: `R-07/${c.fieldId}`,
      kind: "contradiction",
      description: `Two sources disagree on "${spec?.label ?? c.fieldId}".`,
      result: "fail",
      inputs: c.values.map((v) => `${v.value}${v.unit ?? ""} (${v.evidenceId})`).join(" vs "),
      evidenceIds: c.values.map((v) => v.evidenceId),
      reason: `Difference exceeds the tolerance of ${CONTRADICTION_TOLERANCE[c.fieldId] ?? 0}. Both sources are preserved.`,
      resolution: "Worker or reviewer must pick the correct source, or recapture the reading.",
      deterministic: true,
      stepId: spec?.stepId,
    });
  }

  // ---- R-08 observation vs evidence mismatch ---------------------------
  const leak = fields.oil_leakage;
  if (has(leak) && String(leak.value) === "none") {
    const leakPhoto = task.evidence.find(
      (e) => e.stepId === "S3" && e.type === "photo" && !e.supersededBy && e.notes?.includes("leak-visible"),
    );
    if (leakPhoto) {
      out.push({
        ruleId: "R-08/oil_leakage",
        kind: "contradiction",
        description: "Observation says no leakage, but the photograph shows a leak.",
        result: "fail",
        inputs: `observation=none, ${leakPhoto.id}=leak-visible`,
        evidenceIds: [leakPhoto.id],
        reason: "Worker-reported observation conflicts with the captured photograph.",
        resolution: "Show both to the worker and ask which is correct. Do not silently pick one.",
        deterministic: true,
        stepId: "S3",
      });
    }
  }

  // ---- R-09 checklist dependency ---------------------------------------
  for (const step of pack.steps) {
    if (task.stepStatus[step.id] !== "completed") continue;
    for (const dep of step.dependsOn) {
      if (task.stepStatus[dep] !== "completed") {
        out.push({
          ruleId: `R-09/${step.id}`,
          kind: "dependency",
          description: `Step ${step.id} depends on ${dep}.`,
          result: "fail",
          inputs: `${step.id}=completed, ${dep}=${task.stepStatus[dep] ?? "not-started"}`,
          evidenceIds: [],
          reason: "A step was completed before its dependency.",
          resolution: `Reopen ${dep} and complete it first.`,
          deterministic: true,
          stepId: step.id,
        });
      }
    }
  }

  // ---- R-10 authority boundary -----------------------------------------
  const openEsc = task.escalations.filter((e) => e.status === "open");
  out.push({
    ruleId: "R-10/authority",
    kind: "authority",
    description:
      "Safety, certification and legal conclusions stay outside the copilot's authority.",
    result: "pass",
    inputs: `${openEsc.length} open escalation(s)`,
    evidenceIds: openEsc.flatMap((e) => e.relatedEvidenceIds),
    reason:
      openEsc.length > 0
        ? `${openEsc.length} question(s) are parked for a qualified reviewer; the dossier will ship flagged, not answered.`
        : "No out-of-authority request recorded for this task.",
    resolution: openEsc.length ? "Await reviewer conclusion." : "—",
    deterministic: true,
  });

  return out;
}

export function ruleSummary(outcomes: RuleOutcome[]) {
  return {
    pass: outcomes.filter((o) => o.result === "pass").length,
    fail: outcomes.filter((o) => o.result === "fail").length,
    warn: outcomes.filter((o) => o.result === "warn").length,
    na: outcomes.filter((o) => o.result === "not-applicable").length,
    blocking: outcomes.filter((o) => o.result === "fail" && o.kind !== "authority").length,
  };
}

export function mandatoryFieldsComplete(task: Task, pack: TaskPack = getPack(task.packId)) {
  const req = pack.fields.filter((f) => f.required);
  const done = req.filter((f) => has(task.fields[f.id]) || f.sourceKind === "calculated");
  return { done: done.length, total: req.length };
}

export function evidenceCompleteness(task: Task, pack: TaskPack = getPack(task.packId)) {
  const required = pack.steps.flatMap((s) => s.evidenceRequired.map((r) => ({ step: s.id, ...r })));
  const total = required.reduce((a, r) => a + r.min, 0);
  const captured = required.reduce((a, r) => {
    const n = task.evidence.filter(
      (e) =>
        e.stepId === r.step &&
        e.type === r.type &&
        !e.supersededBy &&
        (e.quality === "good" || e.quality === "unchecked"),
    ).length;
    return a + Math.min(n, r.min);
  }, 0);
  return { done: captured, total, pct: total ? Math.round((captured / total) * 100) : 100 };
}

export function reviewReadiness(task: Task): number {
  const outcomes = evaluateRules(task);
  const s = ruleSummary(outcomes);
  const mf = mandatoryFieldsComplete(task);
  const ev = evidenceCompleteness(task);
  const fieldScore = mf.total ? mf.done / mf.total : 1;
  const ruleScore = 1 - Math.min(1, s.blocking / Math.max(1, outcomes.length));
  const raw = fieldScore * 0.4 + (ev.pct / 100) * 0.3 + ruleScore * 0.3;
  return Math.round(Math.max(0, Math.min(1, raw)) * 100);
}
