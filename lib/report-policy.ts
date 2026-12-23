import { organizerPack, organizerIssue, inspect } from "./organizer";
import { z } from "zod";
import type { Task } from "./types";
import { consultPack, consultIssue } from "./consult";
import { handoverIssue } from "./handover";
import { getPack } from "./taskpack";
import { detectConflicts, evaluateRules, ruleSummary } from "./rules";
import { requirements } from "./step-requirements";

const text = z.string().max(8000),
  id = z.string().regex(/^[\w:-]{1,120}$/),
  value = z.union([text, z.number()]);
const source = z.object({ value, evidenceId: id, unit: text.optional() });
const field = z
  .object({
    fieldId: id,
    value: value.nullable(),
    state: text,
    confidence: z.number().min(0).max(1).nullable(),
    evidenceId: id.optional(),
    alternates: z.array(source).max(30).optional(),
    unit: text.optional(),
    sourceKind: text,
    transcript: text.optional(),
  })
  .passthrough();
const evidence = z
  .object({
    id,
    label: text,
    type: z.enum(["audio", "note", "photo", "document", "form"]),
    stepId: id,
    quality: text,
    photoReview: z
      .object({
        sourceId: id,
        checked: z.boolean(),
        marks: z
          .array(
            z
              .object({
                kind: z.enum(["duration", "pulse", "temperature", "manual"]),
                value: z.string().min(1).max(60),
                x: z.number().min(0).max(1),
                y: z.number().min(0).max(1),
                w: z.number().positive().max(1),
                h: z.number().positive().max(1),
              })
              .refine((m) => m.x + m.w <= 1.001 && m.y + m.h <= 1.001),
          )
          .max(11),
      })
      .optional(),
    extracted: z
      .array(z.object({ fieldId: id, value }))
      .max(100)
      .optional(),
    notes: text.optional(),
    capturedAt: text,
    transcript: text.optional(),
    simulated: z.boolean().optional(),
    supersededBy: id.optional(),
    dataUrl: z.string().optional(),
  })
  .passthrough();
const strings = z.array(text).max(200);
const schema = z
  .object({
    id,
    title: text.min(1),
    site: text,
    code: text,
    packId: id,
    packVersion: text,
    currentStepId: id,
    stepStatus: z.record(id, text),
    fields: z.record(id, field),
    evidence: z.array(evidence).max(150),
    conflicts: z
      .array(
        z
          .object({
            id,
            fieldId: id,
            resolved: z.boolean(),
            values: z.array(source).max(30),
            resolutionEvidenceId: id.optional(),
          })
          .passthrough(),
      )
      .max(100),
    escalations: z
      .array(
        z
          .object({
            id,
            status: text,
            reason: text,
            workerRequest: text,
            requiredQualification: text,
            relatedEvidenceIds: strings,
            observedFacts: strings,
            unresolvedIssues: strings,
          })
          .passthrough(),
      )
      .max(50),
    messages: z
      .array(z.object({ id, text, role: text, at: text }).passthrough())
      .max(500),
    audit: z
      .array(
        z
          .object({
            id,
            at: text,
            actor: text,
            role: text,
            action: text,
            detail: text.optional(),
          })
          .passthrough(),
      )
      .max(1000),
    synthetic: z.boolean(),
  })
  .passthrough();
export function parseReport(input: unknown): Task | null {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return null;
  const t = parsed.data as unknown as Task;
  const pack = getPack(t.packId);
  if (
    (t.id.startsWith("org-") || pack.taskType === "organizer") &&
    t.id !== pack.id
  )
    return null;
  if (pack.id !== t.packId || pack.version !== t.packVersion) return null;
  if (new Set(t.evidence.map((e) => e.id)).size !== t.evidence.length)
    return null;
  if (!pack.steps.some((s) => s.id === t.currentStepId)) return null;
  if (
    Object.entries(t.fields).some(
      ([key, f]) => key !== f.fieldId || !pack.fields.some((s) => s.id === key),
    )
  )
    return null;
  for (const e of t.evidence) {
    if (
      e.dataUrl &&
      !(
        /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(
          e.dataUrl,
        ) ||
        /^data:audio\/(webm|ogg|mp4|wav|mpeg)(;codecs=[\w.-]+)?;base64,[A-Za-z0-9+/]+=*$/.test(
          e.dataUrl,
        )
      )
    )
      return null;
  }
  return t;
}
export function blocker(t: Task): string | null {
  const pack = getPack(t.packId);
  const configured = organizerPack(t.packId);
  if (configured) return organizerIssue(configured, t);
  if (pack.taskType === "clinical-documentation") {
    const issue = consultIssue(t);
    if (issue) return issue;
  }
  if (pack.taskType === "handover") {
    const issue = handoverIssue(t, pack);
    if (issue) return issue;
  }
  for (const step of pack.steps) {
    if (t.stepStatus[step.id] !== "completed")
      return "Complete " + step.title + ".";
    const missing = requirements(t, step).find((c) => !c.done);
    if (missing) return "Check " + missing.label + ".";
  }
  for (const e of t.evidence.filter((e) => !e.supersededBy)) {
    if (
      ["photo", "document"].includes(e.type) &&
      !e.dataUrl?.startsWith("data:image/")
    )
      return "Reattach " + e.label + ".";
    if (
      e.type === "audio" &&
      ((t.fields &&
        Object.values(t.fields).some((f) => f.evidenceId === e.id)) ||
        t.escalations.some((x) => x.relatedEvidenceIds.includes(e.id))) &&
      !e.simulated &&
      !e.dataUrl?.startsWith("data:audio/")
    )
      return "Record the missing audio again.";
  }
  for (const spec of pack.fields) {
    const f = t.fields[spec.id];
    if (f?.value != null) {
      if (
        spec.type === "number" &&
        (typeof f.value !== "number" || spec.unit !== f.unit)
      )
        return "Check the number and unit for " + spec.label + ".";
      if (spec.type === "enum" && !spec.enumOptions?.includes(String(f.value)))
        return "Check " + spec.label + ".";
      if (spec.type === "boolean" && f.value !== "true")
        return "Confirm the site.";
      if (
        spec.type === "text" &&
        (typeof f.value !== "string" || !f.value.trim())
      )
        return "Check " + spec.label + ".";
    }
    if (
      f?.value != null &&
      spec.sourceKind !== "calculated" &&
      !t.evidence.some(
        (e) =>
          e.id === f.evidenceId &&
          !e.supersededBy &&
          e.quality === "good" &&
          (e.dataUrl ||
            e.transcript?.trim() ||
            e.extracted?.some(
              (x) => x.fieldId === spec.id && x.value === f.value,
            )),
      )
    )
      return "Provide a source for " + spec.label + ".";
  }
  for (const c of detectConflicts(t)) {
    const f = t.fields[c.fieldId];
    if (
      !t.conflicts.some(
        (x) =>
          x.id === c.id &&
          x.resolved &&
          x.resolutionEvidenceId === f.evidenceId &&
          x.values.some(
            (v) => v.evidenceId === f.evidenceId && v.value === f.value,
          ),
      )
    )
      return "Recheck conflicting readings.";
  }
  return ruleSummary(evaluateRules(t)).blocking
    ? "Resolve failed checks before submitting."
    : null;
}
export function correctionSteps(task: Task) {
  const pack = getPack(task.packId);
  return pack.steps.filter(step => step.fieldIds.length > 0 ||
    (pack.taskType !== "clinical-documentation" && step.evidenceRequired.length > 0));
}

export function correctionIssue(previous: Task, next: Task) {
  const request = previous.changeRequest;
  if (!request) return null;
  if (previous.packId === consultPack.id) return clinicalCorrectionIssue(previous, next);
  const step = getPack(previous.packId).steps.find(s => s.id === request.stepId);
  if (!step) return "Unknown correction step.";
  // Historic requests could target a summary step. Compare the underlying inputs.
  const targets = correctionSteps(previous);
  const scope = targets.some(s=>s.id===step.id) ? [step] : targets;
  const snapshot = (task: Task) => {
    const proof = task.evidence.filter(e => scope.some(s=>s.id===e.stepId) && !e.supersededBy);
    const values = scope.flatMap(s=>s.fieldIds).map(id => String(task.fields[id]?.value ?? "").trim());
    // Metadata-only edits and re-uploading identical media are not corrections.
    const sources = proof.map(e => JSON.stringify([e.type, e.dataUrl, e.transcript?.trim()]));
    return JSON.stringify([values, [...new Set(sources)].sort()]);
  };
  return snapshot(previous) === snapshot(next)
    ? "Update the requested observation or evidence before resubmitting."
    : null;
}

export function clinicalCorrectionIssue(previous: Task, next: Task) {
  const request = previous.changeRequest;
  if (!request || previous.packId !== consultPack.id) return null;
  const field = consultPack.fields.find((f) => f.stepId === request.stepId);
  if (!field) return null; // Older requests could target the final review.
  const photos = (task: Task) =>
    task.evidence.filter(
      (e) =>
        e.stepId === request.stepId && e.type === "photo" && !e.supersededBy,
    );
  const before = photos(previous),
    after = photos(next);
  if (
    String(previous.fields[field.id]?.value).trim() !==
      String(next.fields[field.id]?.value).trim() ||
    before.length !== after.length ||
    before.some(
      (p, i) =>
        p.dataUrl !== after[i].dataUrl ||
        JSON.stringify(p.photoReview?.marks ?? []) !==
          JSON.stringify(after[i].photoReview?.marks ?? []),
    )
  )
    return null;
  return (
    "Update the note or photo for " + field.label + " before resubmitting."
  );
}

export function submission(t: Task, previous?: Task): Task {
  // Only the server can write reviewer history. Client events describe worker activity.
  const configured = organizerPack(t.packId);
  const computed = configured ? inspect(configured, t) : undefined;
  const prior = previous?.audit ?? [];
  const ids = new Set(prior.map((e) => e.id));
  const events = t.audit
    .filter((e) => !ids.has(e.id) && e.role === "worker")
    .map((e) => ({
      id: e.id,
      at: e.at,
      actor: "Worker (device)",
      role: "worker" as const,
      action: e.action,
      detail: e.detail,
    }));
  const escalations = [
    ...(previous?.escalations ?? []),
    ...t.escalations
      .filter((e) => !previous?.escalations.some((old) => old.id === e.id))
      .map((e) => ({
        ...e,
        status: "open" as const,
        reviewerRemarks: undefined,
        reviewerConclusion: undefined,
        reviewedBy: undefined,
        reviewedAt: undefined,
      })),
  ];
  return {
    ...t,
    organizerResults: computed,
    synthetic:
      getPack(t.packId).synthetic ||
      t.synthetic ||
      t.evidence.some((e) => e.simulated),
    audit: [...prior, ...events],
    // The consult has exactly one current question. Rebuild links after any evidence replacement.
    escalations: computed
      ? computed.alerts.map((o) => ({
          id: o.ruleId,
          reason: "Organizer review rule",
          workerRequest: o.reason,
          relatedEvidenceIds: o.evidenceIds,
          observedFacts: [],
          unresolvedIssues: [o.reason],
          requiredQualification: "Qualified reviewer",
          createdAt: new Date().toISOString(),
          status: "open" as const,
        }))
      : t.packId === consultPack.id
        ? [
            {
              id: t.fields.entry3.evidenceId!,
              workerRequest: String(t.fields.entry3.value),
              relatedEvidenceIds: t.evidence
                .filter((e) => !e.supersededBy)
                .map((e) => e.id),
              reason: "Clinical review requested",
              observedFacts: [],
              unresolvedIssues: [],
              requiredQualification: "Qualified clinician",
              createdAt: new Date().toISOString(),
              status: "open",
            },
          ]
        : escalations,
    state: "Expert Review",
    changeRequest: undefined,
    reviewer: {},
  };
}
export function acceptRemote(local: Task, remote: Task) {
  return (
    local.sharedVersion !== remote.sharedVersion ||
    remote.evidence.some(
      (e) => e.dataUrl && !local.evidence.find((l) => l.id === e.id)?.dataUrl,
    )
  );
}
