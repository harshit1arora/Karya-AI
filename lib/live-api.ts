import { workspaceId } from "./workspace-key";
import type { QueuedCommand } from "./idb";

export const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "";

export interface LivePack {
  id: string;
  version: string;
  title: string;
  synthetic: boolean;
  steps: Array<{ id: string; order: number; title: string; instruction: string; instructionHi?: string; evidenceRequired?: Array<{type:string;label:string;min:number}>; fieldIds: string[]; mandatory: boolean }>;
  fields: Array<{ id: string; label: string; type: string; sourceKind?:string; unit?: string; stepId: string; required: boolean }>;
}

export interface LiveTask {
  id: string;
  code: string;
  title: string;
  packId: string;
  packVersion: string;
  state: string;
  currentStepId: string;
  stepStatus: Record<string, string>;
  version: number;
  synthetic: boolean;
  fields: Record<string, { fieldId: string; value: string | number | boolean | null; unit?: string; state: string; derivedFrom?:string[]; evidenceId?: string }>;
  evidence: Array<{ id: string; stepId: string; type: string; label: string; quality: string; status: string; supersededBy?: string; dataUrl?: string; transcript?: string; extracted?: Array<{ fieldId: string; value: string | number; confidence: number | null }> }>;
  conflicts: Array<{ id: string; fieldId: string; resolved: boolean; values: Array<{ value: string | number; evidenceId: string; candidateId: string }> }>;
  escalations: Array<{ id: string; workerRequest: string; status: string }>;
  messages: Array<{ id: string; role: string; text: string; stepId?: string; kind?: string;
                    meta?: { extracted?: Array<{ fieldId: string }>; character?: string; replyService?: string } | null }>;
  readyForReview?: boolean;
  correction?: {stepId:string;changed:boolean;resolved:boolean} | null;
  reviewer: { remarks?:string; name?: string; conclusion?: string; signedAt?: string };
  validation: Array<{ ruleId: string; result: string; reason: string; stepId?: string }>;
}

export class ApiError extends Error {
  constructor(public status: number, public detail: unknown) {
    super(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
}

export function configured(): boolean {
  return !!API_URL;
}

async function token(): Promise<string> {
  const response = await fetch("/api/backend-token", { cache: "no-store", headers: { "x-workspace": workspaceId } });
  if (!response.ok) throw new ApiError(response.status, "Your account cannot reach the backend yet");
  const data = await response.json() as { token: string };
  return data.token;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await token()}`);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers, cache: "no-store" });
  if (!response.ok) {
    let detail: unknown = response.statusText;
    try { detail = (await response.json()).detail; } catch { /* non-JSON provider error */ }
    throw new ApiError(response.status, detail);
  }
  return response.json() as Promise<T>;
}

export async function mutate(task: LiveTask, path: string, body?: Record<string, unknown>,
                             id = crypto.randomUUID()): Promise<LiveTask> {
  return request<LiveTask>(`/api/v1/tasks/${task.id}${path}`, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": id,
                                "If-Match": String(task.version) },
    body: JSON.stringify(body ?? {}),
  });
}

export async function upload(task: LiveTask, stepId: string, type: string, label: string,
                             file: Blob, name: string, id = crypto.randomUUID(), supersedes?: string): Promise<LiveTask> {
  const form = new FormData();
  form.append("step_id", stepId);
  form.append("type", type);
  form.append("label", label);
  form.append("file", file, name);
  if (supersedes) form.append("supersedes", supersedes);
  return request<LiveTask>(`/api/v1/tasks/${task.id}/evidence`, {
    method: "POST", headers: { "Idempotency-Key": id, "If-Match": String(task.version) }, body: form,
  });
}

export async function executeQueued(task: LiveTask, command: QueuedCommand): Promise<LiveTask> {
  if (command.voice) {
    const v = command.voice;
    const withAudio = await upload(task, v.stepId, "audio", "Spoken note", v.file, v.name, `${command.id}-upload`);
    const evidenceId = withAudio.evidence[withAudio.evidence.length - 1]?.id;
    return mutate(withAudio, "/turns", { evidenceId, lang: v.lang, character: v.character }, `${command.id}-turn`);
  }
  if (command.upload) {
    const u = command.upload;
    return upload(task, u.stepId, u.type, u.label, u.file, u.name, command.id, u.supersedes);
  }
  return mutate(task, command.path, command.body, command.id);
}

export async function download(path: string, filename: string): Promise<void> {
  const response = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${await token()}` } });
  if (!response.ok) throw new ApiError(response.status, "Download failed");
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface TaskVersion { id: string; version: number; state: string; updatedAt: string }

/** Which tasks changed since the screen last loaded them. */
export function changedTasks(known: Array<Pick<LiveTask, "id" | "version">>, latest: TaskVersion[]): string[] {
  const seen = new Map(known.map((t) => [t.id, t.version]));
  const changed = latest.filter((t) => seen.get(t.id) !== t.version).map((t) => t.id);
  const gone = known.filter((t) => !latest.some((x) => x.id === t.id)).map((t) => t.id);
  return [...changed, ...gone];
}
