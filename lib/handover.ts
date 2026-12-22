import { jobs, prompts, type Job } from "./assignments";
import type { Task, TaskPack, Evidence, FieldValue } from "./types";
export function handoverPack(j: Job): TaskPack {
  const titles = prompts(j);
  const steps = titles.map((title, i) => ({
    id: "R" + (i + 1),
    order: i + 1,
    title,
    titleHi: title,
    instruction: title,
    instructionHi: title,
    fieldIds: i === 1 ? ["count"] : i === 2 ? ["listed"] : [],
    evidenceRequired:
      i === 0
        ? [{ type: "photo" as const, label: "Stock photo", min: 1 }]
        : i === 2
          ? [{ type: "document" as const, label: "Document photo", min: 1 }]
          : [],
    dependsOn: i ? ["R" + i] : [],
    mandatory: true,
  }));
  return {
    id: "handover-" + j.key,
    version: "1-synthetic",
    title: j.title,
    subtitle: j.item,
    organizer: "Karya practice",
    synthetic: true,
    taskType: "handover",
    steps,
    fields: ["count", "listed"].map((id, i) => ({
      id,
      label: i ? "Quantity on " + j.document : "Counted " + j.item,
      labelHi: titles[i + 1],
      type: "number",
      required: true,
      stepId: "R" + (i + 2),
      sourceKind: "reported",
      range: { min: 0, max: 9999 },
    })),
    calculations: [],
    authorityBoundaries: ["Record observations only"],
    escalationTriggers: [],
  };
}
export const practicePacks = Object.values(jobs)
  .filter((j) => j.key !== "pump")
  .map(handoverPack);
export function blankHandover(j: Job): Task {
  const p = handoverPack(j),
    now = new Date().toISOString();
  return {
    id: p.id,
    packId: p.id,
    packVersion: p.version,
    code: j.key,
    title: j.title,
    site: j.site,
    location: j.site,
    priority: "normal",
    state: "In Progress",
    assignee: "Worker",
    assigneeId: "self",
    createdAt: now,
    updatedAt: now,
    dueAt: "",
    currentStepId: "R1",
    stepStatus: {
      R1: "in-progress",
      R2: "not-started",
      R3: "not-started",
      R4: "not-started",
    },
    fields: {},
    evidence: [],
    audit: [],
    messages: [],
    conflicts: [],
    escalations: [],
    reviewer: {},
    synthetic: true,
  };
}
export function countOf(text: string) {
  const digits = text
    .trim()
    .replace(/[०-९]/g, (x) => String(x.charCodeAt(0) - 2406));
  if (!/^\d{1,4}$/.test(digits)) return null;
  return Number(digits);
}
export function difference(t: Task) {
  const a = t.fields.count?.value,
    b = t.fields.listed?.value;
  return typeof a === "number" && typeof b === "number" ? a - b : null;
}
export function recordStep(
  t: Task,
  step: string,
  items: Evidence[],
  amount?: number,
) {
  const next = step === "R1" ? "R2" : step === "R2" ? "R3" : "R4";
  const fields = { ...t.fields };
  if (amount != null) {
    const id = step === "R2" ? "count" : "listed";
    const f: FieldValue = {
      fieldId: id,
      value: amount,
      sourceKind: "reported",
      confidence: null,
      state: "confirmed",
      confirmedBy: "worker",
      evidenceId: items[0].id,
    };
    fields[id] = f;
  }
  const now = new Date().toISOString();
  const updated: Task = {
    ...t,
    fields,
    currentStepId: next,
    updatedAt: now,
    stepStatus: { ...t.stepStatus, [step]: "completed", R4: "in-progress" },
    evidence: [...t.evidence.filter((e) => e.stepId !== step), ...items],
    audit: [
      ...t.audit,
      {
        id: items[0].id,
        at: now,
        actor: "Worker",
        role: "worker",
        action: "Recorded " + step,
        evidenceId: items[0].id,
        detail: amount === undefined ? "Photo captured" : "Confirmed " + amount,
      },
    ],
  };
  const diff = difference(updated);
  updated.conflicts = diff
    ? [
        {
          id: "count-difference",
          fieldId: "count",
          resolved: false,
          detectedAt: now,
          values: ["count", "listed"].map((k) => ({
            value: fields[k].value!,
            evidenceId: fields[k].evidenceId!,
          })),
        },
      ]
    : [];
  return updated;
}
export function handoverIssue(t: Task, p: TaskPack) {
  if (
    t.id !== p.id ||
    t.title !== p.title ||
    t.site !==
      Object.values(jobs).find((j) => "handover-" + j.key === p.id)?.site
  )
    return "Check the assignment.";
  if (t.currentStepId !== "R4" && t.stepStatus[t.currentStepId] !== "completed")
    return "Finish the requested step.";
  if (t.evidence.length !== 3)
    return "Attach the item photo, count and document.";
  for (const [i, type] of ["photo", "note", "document"].entries()) {
    const e = t.evidence.find((e) => e.stepId === "R" + (i + 1));
    if (
      !e ||
      e.quality !== "good" ||
      e.supersededBy ||
      e.simulated ||
      !(e.type === type || (i === 1 && e.type === "audio"))
    )
      return "Check evidence at step " + (i + 1) + ".";
    if (i > 0) {
      const field = t.fields[i === 1 ? "count" : "listed"];
      if (
        !field ||
        field.evidenceId !== e.id ||
        field.state !== "confirmed" ||
        !Number.isInteger(field.value) ||
        field.value !== countOf(e.transcript ?? "")
      )
        return "Confirm the quantity at step " + (i + 1) + ".";
    }
  }
  if (difference(t) !== 0 || t.conflicts.some((c) => !c.resolved))
    return "The counts differ. Recheck the items and document.";
  return null;
}
