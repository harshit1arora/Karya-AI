"use client";

import { workspaceKey } from "@/lib/workspace-key";
import { requirements } from "@/lib/step-requirements";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { TASK_PACK, getField, getPack } from "@/lib/taskpack";
import { detectConflicts, evaluateRules, ruleSummary } from "@/lib/rules";
import { extract, detectEscalation, missingFieldsForStep } from "@/lib/nlu";
import { buildReply, stepFields } from "@/lib/copilot";
import { buildSeedTasks } from "@/lib/seed";
import { renderSyntheticPhoto, type Defect, type PhotoKind } from "@/lib/demo-images";
import { putBlob, getBlob } from "@/lib/idb";
import { ESCALATION_REPLY, STEP_PROMPTS } from "@/lib/i18n";
import { nowISO, uid } from "@/lib/utils";
import type {
  ChatMessage,
  Conflict,
  Escalation,
  Evidence,
  FieldValue,
  LangCode,
  Role,
  StepStatus,
  Task,
  VoiceSettings,
  WorkflowState,
} from "@/lib/types";

export type ToastTone = "ok" | "warn" | "bad" | "info";

export interface AppState {
  tasks: Task[];
  activeTaskId: string;
  role: Role;
  theme: "light" | "dark";
  voice: VoiceSettings;
  online: boolean;
  liveApi: boolean;
  booted: boolean;
  hydratedImages: boolean;
  toast: { id: string; text: string; tone: ToastTone } | null;

  boot: () => Promise<void>;
  hydrateImages: () => Promise<void>;
  setRole: (r: Role) => void;
  setTheme: (t: "light" | "dark") => void;
  setVoice: (v: Partial<VoiceSettings>) => void;
  setLang: (l: LangCode) => void;
  setOnline: (v: boolean) => void;
  setActiveTask: (id: string) => void;
  notify: (text: string, tone?: ToastTone) => void;
  clearToast: () => void;

  setField: (taskId: string, fieldId: string, patch: Partial<FieldValue>) => void;
  confirmField: (taskId: string, fieldId: string) => void;
  rejectField: (taskId: string, fieldId: string) => void;
  addEvidence: (taskId: string, ev: Evidence) => void;
  retakeEvidence: (taskId: string, evidenceId: string, defect: Defect) => void;
  resolveConflict: (taskId: string, conflictId: string, evidenceId: string) => void;
  submitUtterance: (taskId: string, text: string, opts?: { noisy?: boolean; simulated?: boolean; latencyMs?: number }) => void;
  completeStep: (taskId: string, stepId: string) => void;
  setCurrentStep: (taskId: string, stepId: string) => void;
  createEscalation: (taskId: string, payload: { request: string; qualification: string; reason: string }) => void;
  reviewerSignOff: (taskId: string, payload: { conclusion: string; remarks: string; name: string; qualification: string }) => void;
  reviewerReturn: (taskId: string, note: string, stepId:string) => void;
  setTaskState: (taskId: string, state: WorkflowState) => void;
  resetDemo: () => void;
}

const DEFAULT_VOICE: VoiceSettings = {
  lang: "hi-IN",
  voiceFirst: true,
  largeText: false,
  highContrast: false,
  spokenInstructions: true,
  reducedMotion: false,
  lowBandwidth: false,
};

function auditEvent(
  actor: string,
  role: Role | "system",
  action: string,
  extra: Partial<Task["audit"][number]> = {},
): Task["audit"][number] {
  return { id: uid("A"), at: nowISO(), actor, role, action, ...extra };
}

function msg(
  role: ChatMessage["role"],
  text: string,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return { id: uid("m"), role, text, at: nowISO(), ...extra };
}

/** Recompute derived values and conflicts after any field change. */
function recomputeTask(task: Task): Task {
  const pack = getPack(task.packId);
  const fields = { ...task.fields };

  // calculated fields are always recomputed — the formula wins over any stored value
  for (const spec of pack.fields.filter((f) => f.sourceKind === "calculated")) {
    const inputs = spec.formula?.inputs ?? [];
    const vals: Record<string, number> = {};
    let ok = true;
    for (const k of inputs) {
      const v = fields[k];
      const n = v && v.value !== null ? Number(v.value) : NaN;
      if (!Number.isFinite(n)) ok = false;
      else vals[k] = n;
    }
    if (!ok) {
      fields[spec.id] = {
        ...(fields[spec.id] ?? { fieldId: spec.id, state: "missing", sourceKind: "calculated", confidence: null }),
        value: null,
        state: "missing",
      };
      continue;
    }
    let value: number | null = null;
    if (spec.id === "remaining_service_hours") value = 2000 - (vals.run_hours ?? 0);
    if (spec.id === "temperature_margin") value = 90 - (vals.motor_temperature ?? 0);
    if (value !== null) {
      fields[spec.id] = {
        ...(fields[spec.id] ?? { fieldId: spec.id, sourceKind: "calculated", confidence: null }),
        value: Math.round(value * 100) / 100,
        unit: spec.unit,
        state: "unverified",
        sourceKind: "calculated",
      };
    }
  }

  const next = { ...task, fields };
  const conflicts = detectConflicts(next);
  // keep resolutions already recorded
  const merged: Conflict[] = conflicts.map((c) => {
    const prior = task.conflicts.find((p) => p.id === c.id && p.resolved);
    return prior ? { ...c, ...prior } : c;
  });
  return { ...next, conflicts: merged, updatedAt: nowISO() };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      tasks: [],
      activeTaskId: "t1",
      role: "worker",
      theme: "light",
      voice: DEFAULT_VOICE,
      online: true,
      liveApi: false,
      booted: false,
      hydratedImages: false,
      toast: null,

      boot: async () => {
        if (get().booted) return;
        let tasks = get().tasks;
        if (!tasks.length) {
          tasks = buildSeedTasks();
          // persist seeded images into IndexedDB so a reload can restore them
          for (const t of tasks) {
            for (const e of t.evidence) {
              if (e.dataUrl) await putBlob(e.id, e.dataUrl);
            }
          }
        }
        set({ tasks, booted: true });
        await get().hydrateImages();
        try {
          const res = await fetch("/api/health", { cache: "no-store" });
          const j = (await res.json()) as { liveApi?: boolean };
          set({ liveApi: !!j.liveApi });
        } catch {
          set({ liveApi: false });
        }
      },

      hydrateImages: async () => {
        if (get().hydratedImages) return;
        const tasks = get().tasks;
        let changed = false;
        const next: Task[] = [];
        for (const t of tasks) {
          const ev: Evidence[] = [];
          for (const e of t.evidence) {
            if (!e.dataUrl && (e.type === "photo" || e.type === "document" || e.type === "form")) {
              const blob = await getBlob(e.id);
              if (typeof blob === "string" && blob) {
                ev.push({ ...e, dataUrl: blob });
                changed = true;
                continue;
              }
              if (e.synth) {
                const shot = renderSyntheticPhoto(
                  e.synth.kind as PhotoKind,
                  e.synth.defect as Defect,
                  e.synth.reading,
                );
                ev.push({ ...e, dataUrl: shot.dataUrl });
                changed = true;
                continue;
              }
            }
            ev.push(e);
          }
          next.push({ ...t, evidence: ev });
        }
        set({ tasks: changed ? next : tasks, hydratedImages: true });
      },

      setRole: (role) => set({ role }),
      setTheme: (theme) => {
        try { localStorage.setItem("karya-display-theme", theme); } catch {}
        set({ theme });
      },
      setVoice: (v) => set((s) => ({ voice: { ...s.voice, ...v } })),
      setLang: (lang) => set((s) => ({ voice: { ...s.voice, lang } })),
      setOnline: (online) => set({ online }),
      setActiveTask: (activeTaskId) => set({ activeTaskId }),
      notify: (text, tone = "info") => set({ toast: { id: uid("toast"), text, tone } }),
      clearToast: () => set({ toast: null }),

      setField: (taskId, fieldId, patch) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const existing: FieldValue =
              t.fields[fieldId] ?? {
                fieldId,
                value: null,
                sourceKind: getField(fieldId)?.sourceKind ?? "measured",
                confidence: null,
                state: "missing",
              };
            const updated = recomputeTask({ ...t, fields: { ...t.fields, [fieldId]: { ...existing, ...patch } } });
            return updated;
          }),
        })),

      confirmField: (taskId, fieldId) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const f = t.fields[fieldId];
            if (!f) return t;
            const updated = recomputeTask({
              ...t,
              fields: {
                ...t.fields,
                [fieldId]: { ...f, state: "confirmed", confirmedBy: "worker", confirmedAt: nowISO() },
              },
              audit: [
                ...t.audit,
                auditEvent(t.assignee, "worker", "Field confirmed", {
                  detail: `${fieldId} = ${f.value}${f.unit ? ` ${f.unit}` : ""}`,
                  evidenceId: f.evidenceId,
                  humanConfirmation: true,
                }),
              ],
            });
            return updated;
          }),
        })),

      rejectField: (taskId, fieldId) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const f = t.fields[fieldId];
            if (!f) return t;
            return recomputeTask({
              ...t,
              fields: {
                ...t.fields,
                [fieldId]: { ...f, value: null, state: "missing", confidence: null, confirmedBy: undefined },
              },
              audit: [
                ...t.audit,
                auditEvent(t.assignee, "worker", "Field rejected by worker", {
                  detail: `${fieldId} cleared — value will be re-asked, not guessed`,
                  humanConfirmation: true,
                }),
              ],
            });
          }),
        })),

      addEvidence: (taskId, ev) => {
        if (ev.dataUrl) void putBlob(ev.id, ev.dataUrl);
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            return recomputeTask({
              ...t,
              evidence: [...t.evidence, ev],
              audit: [
                ...t.audit,
                auditEvent(t.assignee, "worker", "Evidence captured", {
                  evidenceId: ev.id,
                  detail: `${ev.label} · quality=${ev.quality} · service=${ev.service}`,
                }),
              ],
            });
          }),
        }));
      },

      retakeEvidence: (taskId, evidenceId, defect) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const old = t.evidence.find((e) => e.id === evidenceId);
            if (!old || !old.synth) return t;
            const shot = renderSyntheticPhoto(
              old.synth.kind as PhotoKind,
              defect,
              old.synth.reading,
            );
            const newId = `${evidenceId}-v${old.version + 1}`;
            const replacement: Evidence = {
              ...old,
              id: newId,
              capturedAt: nowISO(),
              dataUrl: shot.dataUrl,
              quality: shot.metrics.verdict,
              qualityMetrics: shot.metrics,
              version: old.version + 1,
              supersedes: old.id,
              synth: { ...old.synth, defect },
            };
            void putBlob(newId, shot.dataUrl);
            const evidence = t.evidence
              .map((e) => (e.id === evidenceId ? { ...e, supersededBy: newId } : e))
              .concat(replacement);
            return recomputeTask({
              ...t,
              evidence,
              audit: [
                ...t.audit,
                auditEvent(t.assignee, "worker", "Evidence recaptured", {
                  evidenceId: newId,
                  detail: `Supersedes ${old.id} · quality=${shot.metrics.verdict} · original preserved`,
                }),
              ],
            });
          }),
        })),

      resolveConflict: (taskId, conflictId, evidenceId) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const c = t.conflicts.find((x) => x.id === conflictId);
            if (!c) return t;
            const chosen = c.values.find((v) => v.evidenceId === evidenceId);
            if (!chosen) return t;
            const f = t.fields[c.fieldId];
            const conflicts = t.conflicts.map((x) =>
              x.id === conflictId
                ? {
                    ...x,
                    resolved: true,
                    resolvedBy: "worker" as Role,
                    resolution: `Accepted ${chosen.value}${chosen.unit ?? ""} from ${evidenceId}`,
                    resolutionEvidenceId: evidenceId,
                  }
                : x,
            );
            return recomputeTask({
              ...t,
              conflicts,
              fields: f
                ? {
                    ...t.fields,
                    [c.fieldId]: {
                      ...f,
                      value: chosen.value,
                      unit: chosen.unit ?? f.unit,
                      evidenceId,
                      state: "confirmed",
                      confirmedBy: "worker",
                      confirmedAt: nowISO(),
                    },
                  }
                : t.fields,
              audit: [
                ...t.audit,
                auditEvent(t.assignee, "worker", "Contradiction resolved", {
                  detail: `${c.fieldId}: accepted ${chosen.value}${chosen.unit ?? ""} from ${evidenceId}; other source retained in history`,
                  evidenceId,
                  humanConfirmation: true,
                }),
              ],
            });
          }),
        })),

      submitUtterance: (taskId, text, opts) => {
        const lang = get().voice.lang;
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const workerMsg = msg("worker", text, {
              kind: "transcript",
              lang,
              stepId: t.currentStepId,
              simulated: opts?.simulated ?? true,
            });

            // ---- 1. authority boundary first ------------------------------
            const esc = detectEscalation(text, TASK_PACK.escalationTriggers);
            if (esc.isEscalation) {
              const escalation: Escalation = {
                id: uid("ESC"),
                reason: esc.reason,
                workerRequest: text,
                relatedEvidenceIds: t.evidence.filter((e) => !e.supersededBy).map((e) => e.id),
                observedFacts: Object.values(t.fields)
                  .filter((f) => f.value !== null && f.value !== "")
                  .map((f) => `${getField(f.fieldId)?.label ?? f.fieldId}: ${f.value}${f.unit ? ` ${f.unit}` : ""} (${f.evidenceId ?? "no evidence"})`),
                unresolvedIssues: t.conflicts
                  .filter((c) => !c.resolved)
                  .map((c) => `${c.fieldId}: ${c.values.map((v) => v.value).join(" vs ")}`),
                requiredQualification: esc.qualification,
                createdAt: nowISO(),
                status: "open",
              };
              const reply = msg("copilot", lang === "hi-IN" ? ESCALATION_REPLY.hi : ESCALATION_REPLY.en, {
                kind: "escalation",
                stepId: t.currentStepId,
                lang,
              });
              return {
                ...t,
                messages: [...t.messages, workerMsg, reply],
                escalations: [...t.escalations, escalation],
                stepStatus: { ...t.stepStatus, [t.currentStepId]: "escalated" as StepStatus },
                updatedAt: nowISO(),
                audit: [
                  ...t.audit,
                  auditEvent("copilot", "system", "Authority boundary hit", {
                    detail: `Request "${esc.phrase}" → escalated to ${esc.qualification}. No conclusion given.`,
                  }),
                ],
              };
            }

            // ---- 2. deterministic extraction -----------------------------
            const result = extract(text, { noisy: opts?.noisy });
            const found = result.values;
            const low = found.filter((f) => (f.confidence ?? 0) < 0.9);

            const fields = { ...t.fields };
            for (const v of found) {
              const spec = getField(v.fieldId);
              if (!spec) continue;
              const prev = fields[v.fieldId];
              const alternates = [...(prev?.alternates ?? [])];
              const isDifferent =
                prev && prev.value !== null && String(prev.value) !== String(v.value);
              if (isDifferent && prev?.evidenceId && !alternates.some((a) => String(a.value) === String(prev.value))) {
                alternates.push({ value: prev.value as string | number, evidenceId: prev.evidenceId, unit: prev.unit });
              }
              fields[v.fieldId] = {
                fieldId: v.fieldId,
                value: v.value,
                unit: v.unit ?? spec.unit,
                evidenceId: prev?.evidenceId && !isDifferent ? prev.evidenceId : `voice:${workerMsg.id}`,
                sourceKind: spec.sourceKind,
                confidence: v.confidence,
                state: (v.confidence ?? 0) < 0.9 ? "ai-extracted" : "ai-extracted",
                transcript: text,
                span: [0, Math.max(1, Math.round(text.length / 14))],
                alternates: alternates.length ? alternates : undefined,
              };
            }

            // also attach the extraction to an audio evidence record
            const audioEv: Evidence = {
              id: uid("E"),
              type: "audio",
              label: `Spoken note · step ${t.currentStepId}`,
              stepId: t.currentStepId,
              capturedAt: nowISO(),
              quality: opts?.noisy ? "unreadable" : "good",
              service: "sarvam-stt",
              version: 1,
              transcript: text,
              transcriptLang: result.language.lang,
              extracted: found,
              simulated: opts?.simulated ?? true,
            };

            const nextTask = recomputeTask({
              ...t,
              fields,
              evidence: [...t.evidence, audioEv],
            });

            const outcomes = evaluateRules(nextTask);
            const summary = ruleSummary(outcomes);
            const missing = missingFieldsForStep(stepFields(t.currentStepId), found);

            const reply = buildReply({
              extracted: found,
              lowConfidence: low,
              missingFieldIds: missing,
              lang,
              contradictionCount: nextTask.conflicts.filter((c) => !c.resolved).length,
              blockingCount: summary.blocking,
              stepId: t.currentStepId,
            });

            const copilotMsg = msg("copilot", reply.text, {
              kind: reply.kind,
              stepId: t.currentStepId,
              lang,
              meta: {
                extracted: found,
                confidence: found.length ? Math.min(...found.map((f) => f.confidence ?? 0)) : null,
                latencyMs: opts?.latencyMs ?? result.latencyMs,
                service: "sarvam-stt",
              },
            });

            return {
              ...nextTask,
              messages: [...nextTask.messages, workerMsg, copilotMsg],
              stepStatus: {
                ...nextTask.stepStatus,
                [t.currentStepId]:
                  missing.length > 0
                    ? ("evidence-required" as StepStatus)
                    : nextTask.conflicts.some((c) => !c.resolved)
                      ? ("validation-failed" as StepStatus)
                      : ("needs-confirmation" as StepStatus),
              },
              audit: [
                ...nextTask.audit,
                auditEvent("sarvam-stt", "system", "Transcript captured", {
                  evidenceId: audioEv.id,
                  detail: `${result.language.lang}${result.language.mixed ? " (code-mixed)" : ""} · ${result.latencyMs} ms`,
                  modelVersion: "saaras:v4 (simulated extractor in demo mode)",
                }),
                auditEvent("extractor", "system", "Fields extracted", {
                  detail: found.map((f) => `${f.fieldId}=${f.value}${f.unit ?? ""} @${f.confidence}`).join(", ") || "no match",
                }),
                auditEvent("rules-engine", "system", "Validation run", {
                  detail: `${summary.pass} pass · ${summary.fail} fail · ${summary.warn} warn`,
                }),
              ],
            };
          }),
        }));
        void get().notify("Copilot turn recorded", "ok");
      },

      completeStep: (taskId, stepId) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const pack = getPack(t.packId);
            const idx = pack.steps.findIndex((x) => x.id === stepId);
            if(idx<0 || t.currentStepId!==stepId || requirements(t,pack.steps[idx]).some(c=>!c.done)) return t;
            const nextStep = pack.steps[idx + 1];
            return {
              ...t,
              stepStatus: {
                ...t.stepStatus,
                [stepId]: "completed" as StepStatus,
                ...(nextStep && t.stepStatus[nextStep.id] === "not-started"
                  ? { [nextStep.id]: "in-progress" as StepStatus }
                  : {}),
              },
              currentStepId: nextStep ? nextStep.id : stepId,
              state:
                t.state === "Assigned"
                  ? "In Progress"
                  : t.state === "In Progress"
                    ? "Evidence Collection"
                    : t.state,
              updatedAt: nowISO(),
              audit: [
                ...t.audit,
                auditEvent(t.assignee, "worker", "Checklist step completed", {
                  detail: `${stepId} completed${nextStep ? ` → ${nextStep.id}` : " (last step)"}`,
                  humanConfirmation: true,
                }),
              ],
            };
          }),
        })),

      setCurrentStep: (taskId, stepId) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id !== taskId
              ? t
              : {
                  ...t,
                  currentStepId: stepId,
                  stepStatus:
                    t.stepStatus[stepId] === "not-started"
                      ? { ...t.stepStatus, [stepId]: "in-progress" as StepStatus }
                      : t.stepStatus,
                },
          ),
        })),

      createEscalation: (taskId, payload) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const escalation: Escalation = {
              id: uid("ESC"),
              reason: payload.reason,
              workerRequest: payload.request,
              relatedEvidenceIds: t.evidence.filter((e) => !e.supersededBy).map((e) => e.id),
              observedFacts: Object.values(t.fields)
                .filter((f) => f.value !== null && f.value !== "")
                .map((f) => `${getField(f.fieldId)?.label ?? f.fieldId}: ${f.value}${f.unit ? ` ${f.unit}` : ""}`),
              unresolvedIssues: t.conflicts.filter((c) => !c.resolved).map((c) => c.fieldId),
              requiredQualification: payload.qualification,
              createdAt: nowISO(),
              status: "open",
            };
            return {
              ...t,
              escalations: [...t.escalations, escalation],
              state: t.state === "Reviewed" ? t.state : "Expert Review",
              audit: [
                ...t.audit,
                auditEvent(t.assignee, "worker", "Escalation raised", {
                  detail: `${escalation.id} → ${payload.qualification}`,
                }),
              ],
            };
          }),
        })),

      reviewerSignOff: (taskId, payload) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            return {
              ...t,
              state: "Reviewed",
              reviewer: {
                name: payload.name,
                qualification: payload.qualification,
                remarks: payload.remarks,
                conclusion: payload.conclusion,
                signedAt: nowISO(),
              },
              escalations: t.escalations.map((e) =>
                e.status === "open" || e.status === "under-review"
                  ? {
                      ...e,
                      status: "answered" as const,
                      reviewerRemarks: payload.remarks,
                      reviewerConclusion: payload.conclusion,
                      reviewedBy: payload.name,
                      reviewedAt: nowISO(),
                    }
                  : e,
              ),
              stepStatus: { ...t.stepStatus, S8: "completed" as StepStatus },
              audit: [
                ...t.audit,
                auditEvent(payload.name, "reviewer", "Professional conclusion recorded", {
                  detail: `${payload.qualification} · signed off. Separate from worker observations and AI suggestions.`,
                  humanConfirmation: true,
                }),
                auditEvent(payload.name, "reviewer", "State change", {
                  from: t.state,
                  to: "Reviewed",
                }),
              ],
            };
          }),
        })),

      reviewerReturn: (taskId, note, stepId) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== taskId) return t;
            return {
              ...t,
              state: "In Progress",
              currentStepId: stepId,
              stepStatus: {...t.stepStatus,[stepId]:"in-progress"},
              changeRequest: {note,stepId},
              escalations: t.escalations.map((e) =>
                e.status === "open" || e.status === "under-review"
                  ? { ...e, status: "returned" as const, reviewerRemarks: note }
                  : e,
              ),
              audit: [
                ...t.audit,
                auditEvent("Reviewer", "reviewer", "Task returned to worker", {
                  detail: note,
                  humanConfirmation: true,
                }),
              ],
            };
          }),
        })),

      setTaskState: (taskId, state) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  state,
                  changeRequest: state==="Expert Review"?undefined:t.changeRequest,
                  audit: [
                    ...t.audit,
                    auditEvent(t.assignee, "worker", "State change", { from: t.state, to: state }),
                  ],
                }
              : t,
          ),
        })),

      resetDemo: () => {
        const tasks = buildSeedTasks();
        set({ tasks, activeTaskId: "t1", booted: true, hydratedImages: true, toast: null });
        for (const t of tasks) {
          for (const e of t.evidence) if (e.dataUrl) void putBlob(e.id, e.dataUrl);
        }
      },
    }),
    {
      name: "kaarya-work-" + workspaceKey(),
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        tasks: s.tasks.map((t) => ({
          ...t,
          evidence: t.evidence.map((e) => ({ ...e, dataUrl: undefined })),
        })),
        activeTaskId: s.activeTaskId,
        role: s.role,
        theme: s.theme,
        voice: s.voice,
        online: s.online,
      }),
    },
  ),
);

export const selectActiveTask = (s: AppState) => s.tasks.find((t) => t.id === s.activeTaskId);
export const selectTask = (id: string) => (s: AppState) => s.tasks.find((t) => t.id === id);
export const selectStepPrompt = (stepId: string, lang: LangCode) => {
  const p = STEP_PROMPTS[stepId];
  if (!p) return "";
  return lang === "hi-IN" ? p.hi : p.en;
};
