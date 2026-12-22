import {photoIssue} from "./photo-review";
import { conflictBetween, durations } from "./duration";
import type { Task, TaskPack, Evidence } from "./types";
export const conversation = [
  [
    "Concern",
    "What problem would you like to document?",
    "Describe the concern in the person's own words.",
  ],
  [
    "Timeline",
    "When did it start, and what has changed?",
    "Include the duration if known. Record uncertainty explicitly.",
  ],
  [
    "Observation",
    "What did you observe?",
    "Describe only what you saw. You can attach a practice photo or a mock document.",
  ],
  [
    "Expert question",
    "What should the reviewing clinician check?",
    "I’ll pass this on for human judgment. I can’t diagnose or recommend treatment.",
  ],
  [
    "Review",
    "Does this handoff reflect what you recorded?",
    "Check the sources before sending.",
  ],
];
export const consultPack: TaskPack = {
  id: "practice-consult",
  version: "1-synthetic",
  title: "Consultation handoff",
  subtitle: "Fictional case",
  organizer: "Karya practice",
  taskType: "clinical-documentation",
  synthetic: true,
  steps: conversation.map(([title, instruction], i) => ({
    id: "C" + (i + 1),
    title,
    titleHi: title,
    instruction,
    instructionHi: instruction,
    order: i + 1,
    dependsOn: i ? ["C" + i] : [],
    fieldIds: i < 4 ? ["entry" + i] : [],
    mandatory: true,
    evidenceRequired: [],
  })),
  fields: conversation.slice(0, 4).map(([label], i) => ({
    id: "entry" + i,
    label,
    labelHi: label,
    stepId: "C" + (i + 1),
    type: "text",
    sourceKind: "reported",
    required: true,
  })),
  authorityBoundaries: [
    "Documentation only. Clinical decisions require a qualified clinician.",
  ],
  escalationTriggers: [],
  calculations: [],
};
export function newCase(): Task {
  const now = new Date().toISOString();
  return {
    id: consultPack.id,
    packId: consultPack.id,
    packVersion: consultPack.version,
    code: "DOC-01",
    title: consultPack.title,
    site: "Practice clinic",
    location: "",
    priority: "normal",
    state: "In Progress",
    assignee: "Doctor",
    assigneeId: "self",
    createdAt: now,
    updatedAt: now,
    dueAt: "",
    stepStatus: {
      C1: "in-progress",
      C2: "not-started",
      C3: "not-started",
      C4: "not-started",
      C5: "not-started",
    },
    currentStepId: "C1",
    fields: {},
    evidence: [],
    audit: [],
    messages: [],
    escalations: [],
    reviewer: {},
    conflicts: [],
    synthetic: true,
  };
}
export function timelineConflict(t: Task) {
  return conflictBetween(
    String(t.fields.entry0?.value ?? ""),
    String(t.fields.entry1?.value ?? ""),
  );
}
export function consultIssue(t: Task) {
  if (t.id !== consultPack.id || t.title !== consultPack.title)
    return "Check the practice case.";
  for (const f of consultPack.fields) {
    const field = t.fields[f.id],
      source = t.evidence.find((e) => e.id === field?.evidenceId);
    if (
      typeof field?.value !== "string" ||
      !field.value.trim() ||
      field.state !== "confirmed" ||
      source?.stepId !== f.stepId ||
      source?.transcript !== field.value ||
      source.quality !== "good" ||
      !["audio", "note"].includes(source.type) ||
      source.supersededBy
    )
      return "Confirm the source for " + f.label + ".";
  }
  if (
    t.evidence.some(
      (e) =>
        e.type === "photo" &&
        (!e.dataUrl?.startsWith("data:image/") ||
          e.quality !== "good" ||
          !consultPack.fields.some((f) => f.stepId === e.stepId)),
    )
  )
    return "Replace the unclear photo.";
  const mismatch = photoIssue(t);
  if (mismatch) return mismatch;
  if (timelineConflict(t))
    return "The durations differ. Recheck the concern and timeline, or explain the difference without ambiguous numbers.";
  if (
    !t.escalations.some(
      (e) =>
        e.workerRequest === t.fields.entry3.value &&
        e.relatedEvidenceIds.includes(t.fields.entry3.evidenceId!),
    )
  )
    return "Add a question for the clinician.";
  return null;
}
export function addEntry(
  t: Task,
  i: number,
  text: string,
  clip?: string,
  photo?: string,
): Task {
  const spec = consultPack.fields[i],
    at = new Date().toISOString(),
    stepId = spec.stepId;
  const id = crypto.randomUUID(),
    value = text.trim();
  if (!value) throw Error("Please record an observation first.");
  const source: Evidence = {
    id,
    stepId,
    type: clip ? "audio" : "note",
    transcript: value,
    label: spec.label,
    capturedAt: at,
    quality: "good",
    version: 1,
    service: "worker-entry",
    dataUrl: clip,
  };
  const evidence = [...t.evidence.filter((e) => e.stepId !== stepId), source];
  if (photo)
    evidence.push({
      id: crypto.randomUUID(),
      stepId,
      type: "photo",
      label: spec.label + " photo",
      capturedAt: at,
      quality: "good",
      version: 1,
      service: "worker-entry",
      dataUrl: photo,
    });
  const fields = {
    ...t.fields,
    [spec.id]: {
      fieldId: spec.id,
      value,
      sourceKind: "reported" as const,
      confidence: null,
      confirmedBy: "worker" as const,
      state: "confirmed" as const,
      evidenceId: id,
    },
  };
  const stepStatus: Task["stepStatus"] = {
    ...t.stepStatus,
    [stepId]: "completed",
    C5: "in-progress",
  };
  const currentStepId =
    consultPack.fields.find((f) => stepStatus[f.stepId] !== "completed")
      ?.stepId ?? "C5";
  const updated = {
    ...t,
    fields,
    evidence,
    currentStepId,
    stepStatus,
    updatedAt: at,
    audit: [
      ...t.audit,
      {
        id,
        at,
        actor: "Worker",
        role: "worker" as const,
        action: "Confirmed " + spec.label,
        evidenceId: id,
      },
    ],
  };
  if (fields.entry3)
    updated.escalations = [
      {
        id: fields.entry3.evidenceId!,
        reason: "Clinical review requested",
        workerRequest: String(fields.entry3.value),
        relatedEvidenceIds: evidence.map((e) => e.id),
        observedFacts: [],
        unresolvedIssues: [],
        requiredQualification: "Qualified clinician",
        createdAt: at,
        status: "open",
      },
    ];
  return updated;
}

// A single confirmed utterance can cover two checklist fields. Only use an
// explicit onset tied to a concern, never an age, frequency or future plan.
export function includesOnset(note: string) {
  const d = durations(note);
  if (
    d.ambiguous ||
    d.parts.length !== 1 ||
    /\b(?:next|every|old|age|maybe|possibly|about|unsure|not|no|ago or|shayd|shayad|nahi|baad)\b|शायद|लगभग|नहीं|बाद|हर |उम्र/i.test(
      note,
    )
  )
    return false;
  const body = note.trim().toLowerCase();
  const anchor =
    /\b(?:for|since|started|began|past|last)\b|पिछले|(?:दिनों?|दिन|घंटे|हफ्ते|हफ़्ते|महीने|मिनट|साल|डेज़?|hours?|days?|weeks?|months?|minutes?|din|ghante|hafte|mahine)\s+(?:से|se\b)/u;
  // Require an actual concern, not just “for two days”.
  const concern =
    /\b(?:cough|fever|headache|pain|rash|swelling|sore|nausea|dizziness|fatigue|cold|khansi|khaansi|bukhar|bukhaar|dard|sardi)\b|खाँसी|खांसी|बुखार|बुख़ार|दर्द|सूजन|चक्कर|फ़ीवर|फीवर|सर्दी/u;
  return anchor.test(body) && concern.test(body);
}

export function recordTurn(
  task: Task,
  index: number,
  note: string,
  clip?: string,
  photo?: string,
) {
  // A subsequent timing correction must never become an observation.
  if (
    index === 2 &&
    !photo &&
    task.fields.entry1 &&
    task.evidence.some(
      (e) =>
        e.id === task.fields.entry1.evidenceId &&
        e.label === "Timeline from confirmed concern",
    ) &&
    conflictBetween(String(task.fields.entry1.value), note) &&
    /^(?:it started|actually|correction|no[, ]|i meant|नहीं|मेरा मतलब|असल में|nahi|mera matlab)/i.test(
      note.trim(),
    )
  ) {
    return addEntry(task, 1, note, clip);
  }
  const saved = addEntry(task, index, note, clip, photo);
  const linkedBefore = task.evidence.some(
    (e) =>
      e.id === task.fields.entry1?.evidenceId &&
      e.label === "Timeline from confirmed concern",
  );
  if (index !== 0 || (task.fields.entry1 && !linkedBefore)) return saved;
  if (!includesOnset(note)) {
    if (linkedBefore) {
      // Editing the source must not leave a stale automatically copied timeline.
      delete saved.fields.entry1;
      saved.evidence = saved.evidence.filter(
        (e) => e.id !== task.fields.entry1.evidenceId,
      );
      saved.stepStatus.C2 = "in-progress";
      saved.currentStepId = "C2";
      for (const escalation of saved.escalations)
        escalation.relatedEvidenceIds = saved.evidence.map((e) => e.id);
    }
    return saved;
  }
  // Keep one original recording and a verbatim text reference for step C2.
  const linked = addEntry(saved, 1, note);
  const source = linked.evidence.find(
    (e) => e.id === linked.fields.entry1.evidenceId,
  )!;
  source.label = "Timeline from confirmed concern";
  linked.audit.at(-1)!.action =
    "Timeline copied from concern " + saved.fields.entry0.evidenceId;
  return linked;
}
