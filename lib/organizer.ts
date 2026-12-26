import { verdictFor } from "./image-quality";
import { z } from "zod";
import { practiceByRole } from "./practice";
import { professionOf } from "./professions";
import registry from "../packs/organizer.json";
import type { Task, TaskPack, RuleOutcome } from "./types";

const key = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,31}$/)
  .refine((s) => !Object.hasOwn(Object.prototype, s), "Reserved ID");
const label = z.string().trim().min(1).max(120);
const numeric = z.number().finite().min(-1e12).max(1e12);
const input = z.strictObject({
  id: key,
  label,
  type: z.enum(["text", "number", "choice"]),
  required: z.boolean(),
  unit: label.optional(),
  min: numeric.optional(),
  max: numeric.optional(),
  integer: z.boolean().optional(),
  choices: z.array(label).min(2).max(24).optional(),
  evidence: z
    .array(
      z.strictObject({
        type: z.enum(["photo", "document", "audio"]),
        min: z.number().int().min(1).max(5),
      }),
    )
    .max(3)
    .default([]),
});
const operand = z.union([key, numeric]);
const definition = z.strictObject({
  id: key,
  version: z.number().int().min(1).max(99999),
  title: label,
  organizer: label,
  synthetic: z.boolean(),
  steps: z
    .array(
      z.strictObject({
        id: key,
        title: label,
        instruction: z.string().trim().min(1).max(800),
        fields: z.array(input).min(1).max(12),
      }),
    )
    .min(1)
    .max(30),
  calculations: z
    .array(
      z.strictObject({
        id: key,
        label,
        op: z.enum(["add", "subtract", "multiply", "divide"]),
        left: operand,
        right: operand,
        unit: label.optional(),
        precision: z.number().int().min(0).max(6),
      }),
    )
    .max(32),
  rules: z
    .array(
      z.strictObject({
        id: key,
        left: key,
        op: z.enum(["eq", "ne", "lt", "lte", "gt", "gte"]),
        right: z.union([operand, z.strictObject({ literal: label })]),
        severity: z.enum(["block", "review"]),
        message: z.string().trim().min(1).max(320),
      }),
    )
    .max(64),
});
export type Definition = z.infer<typeof definition>;
export type Input = Definition["steps"][number]["fields"][number];
export type Pack = TaskPack & { config: Definition };
export function compilePack(raw: unknown): Pack {
  const parsed = definition.safeParse(raw);
  if (!parsed.success)
    throw Error(
      parsed.error.issues
        .slice(0, 3)
        .map((e) => e.path.join(".") + " " + e.message)
        .join(" · "),
    );
  const d = parsed.data;
  const ids = new Set<string>(),
    types = new Map<string, string>(),
    required = new Set<string>();
  function unique(id: string) {
    if (ids.has(id)) throw Error("Duplicate ID " + id);
    ids.add(id);
  }
  function kind(x: number | string) {
    if (typeof x === "number") return "number";
    if (!required.has(x))
      throw Error(
        "Reference must be a previous calculation or required field: " + x,
      );
    return types.get(x);
  }
  let total = 0;
  for (const step of d.steps) {
    unique(step.id);
    if (!step.fields.some((f) => f.required))
      throw Error("Add a required field to " + step.title);
    for (const f of step.fields) {
      unique(f.id);
      types.set(f.id, f.type === "number" ? "number" : "text");
      if (f.required) required.add(f.id);
      if (
        f.type !== "number" &&
        [f.unit, f.integer, f.min, f.max].some((x) => x !== undefined)
      )
        throw Error("Numeric constraints on " + f.id);
      if (
        (f.type === "choice") !== !!f.choices ||
        new Set(f.choices).size !== (f.choices?.length ?? 0)
      )
        throw Error("Invalid choices for " + f.id);
      if ((f.min ?? -Infinity) > (f.max ?? Infinity))
        throw Error("Reversed range for " + f.id);
      if (new Set(f.evidence.map((e) => e.type)).size !== f.evidence.length)
        throw Error("Repeated evidence type for " + f.id);
      total += 1 + f.evidence.reduce((n, e) => n + e.min, 0);
    }
  }
  if (total > 150) throw Error("Too many evidence slots");
  for (const c of d.calculations) {
    unique(c.id);
    if (
      kind(c.left) !== "number" ||
      kind(c.right) !== "number" ||
      (typeof c.left === "number" && typeof c.right === "number") ||
      (c.op === "divide" && c.right === 0)
    )
      throw Error("Invalid calculation " + c.id);
    types.set(c.id, "number");
    required.add(c.id);
  }
  for (const r of d.rules) {
    unique(r.id);
    const type = kind(r.left);
    if (
      type !== (typeof r.right === "object" ? "text" : kind(r.right)) ||
      (type !== "number" && !["eq", "ne"].includes(r.op))
    )
      throw Error("Invalid comparison " + r.id);
  }
  return {
    id: "org-" + d.id + "-v" + d.version,
    version: String(d.version),
    title: d.title,
    organizer: d.organizer,
    subtitle: "Organizer checklist",
    taskType: "organizer",
    synthetic: d.synthetic,
    config: d,
    steps: d.steps.map((s, i) => ({
      id: s.id,
      title: s.title,
      titleHi: s.title,
      order: i + 1,
      instruction: s.instruction,
      instructionHi: s.instruction,
      dependsOn: i ? [d.steps[i - 1].id] : [],
      mandatory: true,
      fieldIds: s.fields.map((f) => f.id),
      evidenceRequired: s.fields.flatMap((f) =>
        f.evidence.map((e) => ({ ...e, label: f.label })),
      ),
    })),
    fields: d.steps.flatMap((s) =>
      s.fields.map((f) => ({
        id: f.id,
        label: f.label,
        labelHi: f.label,
        stepId: s.id,
        sourceKind: "reported" as const,
        type: f.type === "choice" ? ("enum" as const) : f.type,
        unit: f.unit,
        required: f.required,
        enumOptions: f.choices,
      })),
    ),
    calculations: d.calculations.map((c) => ({
      id: c.id,
      label: c.label,
      expression: [c.left, c.op, c.right].join(" "),
      inputs: [c.left, c.right].filter(
        (v): v is string => typeof v === "string",
      ),
      description: c.label,
    })),
    authorityBoundaries: [
      "Record observations only. A qualified reviewer makes professional decisions.",
    ],
    escalationTriggers: [],
  };
}
const registered=registry.map(compilePack);
const practices=new Map(Object.values(practiceByRole).map(spec=>[spec.id,compilePack(spec)]));
export const organizerPacks = [...registered,...practices.values()];
export function practiceFor(role:string){
 return registered.find(pack=>!pack.synthetic) ?? practices.get(practiceByRole[professionOf(role)].id)!;
}
if (new Set(organizerPacks.map((p) => p.id)).size !== organizerPacks.length)
  throw Error("Duplicate organizer pack version");
export const organizerPack = (id: string) =>
  organizerPacks.find((p) => p.id === id);
export function newAssignment(p: Pack): Task {
  const now = new Date().toISOString();
  return {
    id: p.id,
    packId: p.id,
    packVersion: p.version,
    code: p.id,
    title: p.title,
    site: p.organizer,
    location: "",
    priority: "normal",
    state: "In Progress",
    assignee: "Worker",
    assigneeId: "self",
    createdAt: now,
    updatedAt: now,
    dueAt: "",
    stepStatus: Object.fromEntries(
      p.steps.map((s, i) => [s.id, i ? "not-started" : "in-progress"]),
    ),
    currentStepId: p.steps[0].id,
    fields: {},
    evidence: [],
    conflicts: [],
    audit: [],
    escalations: [],
    messages: [],
    reviewer: {},
    synthetic: p.synthetic,
  };
}

export function slots(f: Input) {
  return f.evidence.flatMap((e) =>
    Array.from({ length: e.min }, (_, i) => ({
      type: e.type,
      label: f.label + " · " + e.type + " " + (i + 1),
      id: f.id + ":" + e.type + ":" + i,
    })),
  );
}
export function recordField(
  t: Task,
  f: Input,
  stepId: string,
  raw: string,
): Task {
  const value = raw.trim(),
    fields = { ...t.fields },
    note = f.id + ":note";
  const evidence = t.evidence.filter((e) => e.id !== note);
  if (!value) {
    delete fields[f.id];
    return { ...t, fields, evidence };
  }
  const now = new Date().toISOString();
  const v =
    f.type === "number" && /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)
      ? Number(value)
      : value;
  fields[f.id] = {
    fieldId: f.id,
    value: v,
    unit: f.unit,
    state: "confirmed",
    sourceKind: "reported",
    confirmedBy: "worker",
    confidence: null,
    evidenceId: note,
  };
  evidence.push({
    id: note,
    type: "note",
    label: f.label,
    stepId,
    transcript: raw,
    capturedAt: now,
    quality: "good",
    service: "worker-entry",
    version: 1,
  });
  return { ...t, fields, evidence };
}
type Result = { value: number | string; ids: string[]; step: number };
export function inspect(p: Pack, t: Task) {
  const outcomes: RuleOutcome[] = [];
  const values = new Map<string, Result>();
  const used = new Set<string>(),
    media = new Set<string>();
  function problem(
    step: number,
    reason: string,
    id: string,
    ids: string[] = [],
    review = false,
  ) {
    outcomes.push({
      ruleId: id,
      stepId: p.steps[step].id,
      kind: p.config.rules.some((r) => r.id === id)
        ? "contradiction"
        : p.config.calculations.some((c) => c.id === id)
          ? "calculation"
          : id.includes(":")
            ? "evidence"
            : "mandatory",
      description: reason,
      result: review ? "warn" : "fail",
      inputs: ids.join(", "),
      evidenceIds: ids,
      reason,
      resolution: "",
      deterministic: true,
    });
  }
  if (
    t.id !== p.id ||
    t.packVersion !== p.version ||
    t.packId !== p.id ||
    t.code !== p.id ||
    t.synthetic !== p.synthetic ||
    t.conflicts.length > 0 ||
    t.title !== p.title ||
    t.site !== p.organizer ||
    Object.keys(t.fields).some((k) => !p.fields.some((f) => f.id === k))
  )
    problem(0, "Check the assignment and pack version.", "pack");
  p.config.steps.forEach((s, step) => {
    for (const f of s.fields) {
      const field = t.fields[f.id],
        id = f.id + ":note";
      if (
        !field &&
        !f.required &&
        !slots(f).some((slot) => t.evidence.some((e) => e.id === slot.id))
      )
        continue;
      const note = t.evidence.find((e) => e.id === id);
      const v = field?.value;
      if (
        !field ||
        field.confirmedBy !== "worker" ||
        field.fieldId !== f.id ||
        field.state !== "confirmed" ||
        field.unit !== f.unit ||
        field.sourceKind !== "reported" ||
        field.evidenceId !== id ||
        note?.type !== "note" ||
        note.label !== f.label ||
        note.dataUrl ||
        note.simulated ||
        note.stepId !== s.id ||
        note.supersededBy ||
        note.quality !== "good" ||
        !note.transcript?.trim() ||
        note.transcript.length > 1500 ||
        (f.type === "number"
          ? typeof v !== "number" ||
            !Number.isFinite(v) ||
            !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(note.transcript.trim()) ||
            Number(note.transcript) !== v ||
            Math.abs(v) > 1e12 ||
            v < (f.min ?? -Infinity) ||
            v > (f.max ?? Infinity) ||
            (f.integer && !Number.isSafeInteger(v))
          : typeof v !== "string" ||
            v !== note.transcript.trim() ||
            !v.trim() ||
            (f.choices && !f.choices.includes(v)))
      ) {
        problem(
          step,
          "Check " +
            f.label +
            (f.type === "number"
              ? " (" +
                [
                  f.integer ? "whole number" : "number",
                  f.min != null ? "min " + f.min : "",
                  f.max != null ? "max " + f.max : "",
                ]
                  .filter(Boolean)
                  .join(", ") +
                ")"
              : ""),
          f.id,
        );
        if (note) used.add(id);
        for (const slot of slots(f)) used.add(slot.id);
        continue;
      }
      used.add(id);
      const ids = [id];
      for (const slot of slots(f)) {
        const e = t.evidence.find((a) => a.id === slot.id);
        used.add(slot.id);
        const valid =
          e?.type === slot.type &&
          e.label === slot.label &&
          e.stepId === s.id &&
          !e.supersededBy &&
          !e.simulated &&
          e.quality === "good" &&
          e.dataUrl &&
          (slot.type === "audio"
            ? e.dataUrl.startsWith("data:audio/")
            : e.dataUrl.startsWith("data:image/") &&
              e.qualityMetrics?.verdict === "good" &&
              [
                e.qualityMetrics.luminance,
                e.qualityMetrics.sharpness,
                e.qualityMetrics.contrast,
              ].every(Number.isFinite) &&
              verdictFor(e.qualityMetrics).verdict === "good");
        if (!valid)
          problem(step, "Attach clear evidence for " + slot.label, slot.id);
        else if (media.has(e.dataUrl!))
          problem(step, "Use a different source for " + slot.label, slot.id);
        else {
          media.add(e.dataUrl!);
          ids.push(slot.id);
        }
      }
      if (ids.length === 1 + slots(f).length)
        values.set(f.id, { value: v!, ids, step });
    }
  });
  if (
    t.evidence.some((e) => !used.has(e.id)) ||
    new Set(t.evidence.map((e) => e.id)).size !== t.evidence.length
  )
    problem(0, "Remove unexpected or duplicate sources.", "sources");
  const get = (x: string | number): Result | undefined =>
    typeof x === "number" ? { value: x, step: 0, ids: [] } : values.get(x);
  for (const c of p.config.calculations) {
    const a = get(c.left),
      b = get(c.right);
    if (!a || !b) continue;
    const x = Number(a.value),
      y = Number(b.value),
      step = Math.max(a.step, b.step),
      ids = [...new Set([...a.ids, ...b.ids])];
    const n =
      c.op === "add"
        ? x + y
        : c.op === "subtract"
          ? x - y
          : c.op === "multiply"
            ? x * y
            : x / y;
    if (!Number.isFinite(n) || Math.abs(n) > 1e12)
      problem(step, "Check the inputs for " + c.label, c.id, ids);
    else values.set(c.id, { value: Number(n.toFixed(c.precision)), step, ids });
  }
  for (const r of p.config.rules) {
    const a = get(r.left),
      b =
        typeof r.right === "object"
          ? { value: r.right.literal, step: 0, ids: [] }
          : get(r.right);
    if (!a || !b) continue;
    const x = a.value,
      y = b.value;
    const pass =
      r.op === "eq"
        ? x === y
        : r.op === "ne"
          ? x !== y
          : r.op === "gt"
            ? x > y
            : r.op === "gte"
              ? x >= y
              : r.op === "lt"
                ? x < y
                : x <= y;
    const step = Math.max(a.step, b.step),
      ids = [...new Set([...a.ids, ...b.ids])];
    if (!pass) problem(step, r.message, r.id, ids, r.severity === "review");
    else
      outcomes.push({
        ruleId: r.id,
        kind: "calculation",
        description: r.message,
        result: "pass",
        reason: "Passed",
        resolution: "",
        inputs: "",
        evidenceIds: ids,
        deterministic: true,
        stepId: p.steps[step].id,
      });
  }
  return {
    outcomes,
    calculations: p.config.calculations.map((c) => ({
      ...c,
      ...values.get(c.id),
    })),
    failures: outcomes.filter((o) => o.result === "fail"),
    alerts: outcomes.filter((o) => o.result === "warn"),
  };
}

export function organizerIssue(p: Pack, t: Task) {
  const check = inspect(p, t);
  if (check.failures.length) return check.failures[0].reason;
  const missing = p.steps.find((s) => t.stepStatus[s.id] !== "completed");
  return missing ? "Complete " + missing.title : null;
}
export function advance(p: Pack, t: Task) {
  const index = p.steps.findIndex((s) => s.id === t.currentStepId);
  if (index < 0) throw Error("Unknown step");
  const problem = inspect(p, t).failures.find(
    (o) => p.steps.findIndex((s) => s.id === o.stepId) <= index,
  );
  if (problem) throw Error(problem.reason);
  if (p.steps.slice(0, index).some((s) => t.stepStatus[s.id] !== "completed"))
    throw Error("Complete earlier steps first.");
  const now = new Date().toISOString();
  const next = p.steps[index + 1];
  return {
    ...t,
    updatedAt: now,
    currentStepId: next?.id ?? t.currentStepId,
    stepStatus: Object.fromEntries(
      p.steps.map((s, i) => [
        s.id,
        i <= index
          ? "completed"
          : i === index + 1
            ? "in-progress"
            : "not-started",
      ]),
    ),
    audit: [
      ...t.audit,
      {
        id: crypto.randomUUID(),
        at: now,
        actor: "Worker",
        role: "worker" as const,
        action: "Confirmed " + p.steps[index].title,
        humanConfirmation: true,
      },
    ],
  } as Task;
}
