"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { enqueueCommand, queuedCommands, removeQueuedCommand, replaceQueuedCommand, type QueuedCommand } from "@/lib/idb";
import { ApiError, configured, download, executeQueued, mutate, request,
  upload, type LivePack, type LiveTask } from "@/lib/live-api";

type Identity = { id: string; name: string; role: "worker" | "reviewer" | "admin"; qualification?: string };
type PackSummary = Pick<LivePack, "id" | "version" | "title" | "synthetic">;
type Candidate = { id: string; evidenceId: string; value: string | number; status: string; confidence: number | null };
type UserSummary = { id: string; name: string; email?: string; role: "worker" | "reviewer" | "admin"; qualification?: string };

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function LiveWorkspace() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [packs, setPacks] = useState<PackSummary[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [tasks, setTasks] = useState<LiveTask[]>([]);
  const [task, setTask] = useState<LiveTask | null>(null);
  const [pack, setPack] = useState<LivePack | null>(null);
  const [candidates, setCandidates] = useState<Record<string, Candidate[]>>({});
  const [pending, setPending] = useState(0);
  const [syncItems, setSyncItems] = useState<QueuedCommand[]>([]);
  const [syncConflict, setSyncConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [note, setNote] = useState("");
  const [transcriptEvidenceId, setTranscriptEvidenceId] = useState("");
  const [fieldEntry, setFieldEntry] = useState<Record<string, string>>({});
  const [reviewRemarks, setReviewRemarks] = useState("");
  const [reviewConclusion, setReviewConclusion] = useState("");
  const [newTask, setNewTask] = useState({ code: "", title: "", pack: "", assignee: "", reviewer: "" });
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);

  const selectTask = useCallback(async (id: string) => {
    const next = await request<LiveTask>(`/api/v1/tasks/${id}`);
    const spec = await request<LivePack>(`/api/v1/packs/${encodeURIComponent(next.packId)}/${encodeURIComponent(next.packVersion)}`);
    setTask(next);
    setPack(spec);
  }, []);

  async function refreshQueue(actorId = identity?.id) {
    const items = actorId ? (await queuedCommands()).filter((item) => item.actorId === actorId) : [];
    setSyncItems(items);
    setPending(items.length);
  }

  const refresh = useCallback(async (selectedId?: string) => {
    const [me, packList, taskList] = await Promise.all([
      request<Identity>("/api/v1/me"), request<PackSummary[]>("/api/v1/packs"),
      request<LiveTask[]>("/api/v1/tasks"),
    ]);
    setIdentity(me); setPacks(packList); setTasks(taskList);
    setUsers(me.role === "admin" ? await request<UserSummary[]>("/api/v1/users") : []);
    const id = selectedId || taskList[0]?.id;
    if (id) await selectTask(id);
    else { setTask(null); setPack(null); }
    await refreshQueue(me.id);
  }, [selectTask]);

  useEffect(() => {
    if (configured()) void refresh().catch((e) => setError(message(e)));
    void refreshQueue().catch(() => undefined);
  }, [refresh]);

  useEffect(() => {
    if (!task || !pack) return;
    let cancelled = false;
    Promise.all(pack.fields.map(async (f) => [f.id, await request<Candidate[]>(`/api/v1/tasks/${task.id}/fields/${f.id}/candidates`)] as const))
      .then((rows) => { if (!cancelled) setCandidates(Object.fromEntries(rows)); })
      .catch((e) => { if (!cancelled) setError(message(e)); });
    return () => { cancelled = true; };
  }, [task?.id, task?.version, pack?.version]);

  useEffect(() => {
    const onOnline = () => { void replay(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // replay reads current state when the connection returns
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity]);

  useEffect(() => {
    const processing = task?.evidence.find((e) => e.status === "processing" && !e.supersededBy);
    if (!processing || !task || !navigator.onLine) return;
    const timer = setTimeout(() => {
      void mutate(task, `/evidence/${processing.id}/process`).then((next) => {
        setTask(next);
      }).catch((e) => setError(message(e)));
    }, 4000);
    return () => clearTimeout(timer);
  }, [task]);

  async function replay() {
    if (!identity || !navigator.onLine) return;
    setBusy(true); setError("");
    try {
      const commands = (await queuedCommands()).filter((item) => item.actorId === identity.id);
      const snapshots = new Map<string, LiveTask>();
      for (const command of commands) {
        let current = snapshots.get(command.taskId);
        if (!current) {
          current = await request<LiveTask>(`/api/v1/tasks/${command.taskId}`);
          if (current.version !== command.baseVersion) {
            throw new Error(`Task ${current.code} changed while offline. Review it before retrying queued actions.`);
          }
        }
        const updated = await executeQueued(current, command);
        snapshots.set(command.taskId, updated);
        await removeQueuedCommand(command.id);
      }
      await refreshQueue();
      setSyncConflict(false);
      await refresh(task?.id);
      if (commands.length) setNotice(`${commands.length} queued action(s) synced.`);
    } catch (e) { setError(message(e)); if (message(e).includes("changed while offline")) setSyncConflict(true); }
    finally { setBusy(false); }
  }

  async function queue(command: Omit<QueuedCommand, "id" | "actorId" | "createdAt">, id = crypto.randomUUID()) {
    if (!identity) throw new Error("Sign in before saving an offline action");
    await enqueueCommand({ ...command, id, actorId: identity.id, createdAt: new Date().toISOString() });
    await refreshQueue();
    setNotice("Saved locally. This action is pending sync and cannot count toward review readiness yet.");
  }

  async function act(path: string, body?: Record<string, unknown>) {
    if (!task) return;
    setError(""); setNotice("");
    const id = crypto.randomUUID();
    const command = { taskId: task.id, baseVersion: task.version, path, body };
    if (!navigator.onLine) { await queue(command, id); return; }
    setBusy(true);
    try { setTask(await mutate(task, path, body, id)); }
    catch (e) {
      if (e instanceof TypeError) await queue(command, id);
      else setError(message(e));
    }
    finally { setBusy(false); }
  }

  async function capture(file: File, type: string, supersedes?: string) {
    if (!task) return;
    const stepId = task.currentStepId;
    const id = crypto.randomUUID();
    const command = { taskId: task.id, baseVersion: task.version, path: "/evidence",
                      upload: { stepId, type, label: file.name, file, name: file.name, supersedes } };
    if (!navigator.onLine) {
      await queue(command, id);
      return;
    }
    setBusy(true); setError("");
    try { setTask(await upload(task, stepId, type, file.name, file, file.name, id, supersedes)); }
    catch (e) {
      if (e instanceof TypeError) await queue(command, id);
      else setError(message(e));
    }
    finally { setBusy(false); }
  }

  async function voice(blob: Blob, name: string) {
    if (!task) return;
    const id = crypto.randomUUID();
    const command = { taskId: task.id, baseVersion: task.version, path: "/turns",
                      voice: { stepId: task.currentStepId, file: blob, name, lang: "hi-IN" } };
    if (!navigator.onLine) {
      await queue(command, id);
      return;
    }
    setBusy(true); setError("");
    try {
      const withAudio = await upload(task, task.currentStepId, "audio", "Spoken note", blob, name, `${id}-upload`);
      setTask(withAudio);
      const evidenceId = withAudio.evidence[withAudio.evidence.length - 1]?.id;
      setTask(await mutate(withAudio, "/turns", { evidenceId, lang: "hi-IN" }, `${id}-turn`));
    } catch (e) {
      if (e instanceof TypeError) await queue(command, id);
      else setError(message(e));
    }
    finally { setBusy(false); }
  }

  async function toggleRecording() {
    if (recorder.current?.state === "recording") { recorder.current.stop(); setRecording(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const instance = new MediaRecorder(stream);
      chunks.current = [];
      instance.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      instance.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const mime = instance.mimeType || "audio/webm";
        void voice(new Blob(chunks.current, { type: mime }), mime.includes("mp4") ? "note.m4a" : "note.webm");
      };
      instance.start(); recorder.current = instance; setRecording(true);
    } catch (e) { setError(message(e)); }
  }

  async function enterField(fieldId: string, evidenceId: string, type: string, unit?: string) {
    const raw = fieldEntry[fieldId]?.trim();
    if (!raw) return;
    const value = type === "number" ? Number(raw) : type === "boolean" ? raw === "true" : raw;
    if (type === "number" && !Number.isFinite(value)) { setError("Enter a valid number."); return; }
    await act("/fields", { fieldId, evidenceId, value, unit });
    setFieldEntry((current) => ({ ...current, [fieldId]: "" }));
  }

  const currentStep = pack?.steps.find((step) => step.id === task?.currentStepId);
  const failures = task?.validation.filter((rule) => rule.result === "fail") ?? [];

  return (
    <>
      <link rel="stylesheet" href="/daisyui.css" />
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h1 className="text-2xl font-semibold">Connected workspace</h1>
            <p className="text-sm opacity-70">Server-backed field tasks and expert review</p></div>
          <div className="flex gap-2"><a className="btn btn-sm" href="/app/profile">Profile</a></div>
        </div>

        {!configured() && <div role="alert" className="alert alert-warning">The backend URL is not configured for this deployment yet.</div>}
        {error && <div role="alert" className="alert alert-error break-all">{error}</div>}
        {notice && <div role="status" className="alert alert-info">{notice}</div>}

        {configured() && !identity && !error && <p className="text-sm opacity-70">Loading your assignments...</p>}

        {identity && <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-outline">{identity.name} · {identity.role}</span>
            <span className={`badge ${typeof navigator !== "undefined" && navigator.onLine ? "badge-success" : "badge-warning"}`}>{typeof navigator !== "undefined" && navigator.onLine ? "Online" : "Offline"}</span>
            <span className={`badge ${pending ? "badge-warning" : "badge-success"}`}>{pending} pending sync</span>
            <button className="btn btn-sm" onClick={() => void replay()} disabled={busy || !navigator.onLine || !pending}>Sync now</button>
            <button className="btn btn-sm" onClick={() => void refresh(task?.id)} disabled={busy}>Refresh</button>
          </div>
          {syncItems.length > 0 && <div className="card card-border bg-base-100"><div className="card-body">
            <h2 className="card-title">Pending sync</h2>
            <p className="text-sm">Queued actions are stored on this device. They do not change the review dossier until the server accepts them.</p>
            {syncItems.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{item.upload ? `Upload ${item.upload.label}` : item.voice ? "Voice turn" : item.path} · task {item.taskId.slice(-8)}</span>
              <button className="btn btn-xs" onClick={async () => { await removeQueuedCommand(item.id); await refreshQueue(); }}>Discard</button>
            </div>)}
            {syncConflict && task && <div role="alert" className="alert alert-warning">
              Review the latest task above, then explicitly retry its queued actions against this version.
              <button className="btn btn-sm" onClick={async () => {
                const latest = await request<LiveTask>(`/api/v1/tasks/${task.id}`);
                setTask(latest);
                for (const item of await queuedCommands()) {
                  if (item.actorId === identity.id && item.taskId === task.id)
                    await replaceQueuedCommand({ ...item, baseVersion: latest.version });
                }
                setSyncConflict(false); await replay();
              }}>Retry after review</button>
            </div>}
          </div></div>}

          {identity.role === "admin" && <div className="card card-border bg-base-100"><div className="card-body">
            <h2 className="card-title">Task administration</h2>
            <p className="text-sm">Accounts appear here after each person signs in and opens the connected workspace once.</p>
            <div className="space-y-2">{users.map((person) => <form key={person.id} className="grid gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_130px_1fr_auto]"
              onSubmit={async (event) => { event.preventDefault(); setError("");
                const form = new FormData(event.currentTarget);
                try { await request(`/api/v1/users/${person.id}/role`, { method: "POST", headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ role: form.get("role"), qualification: form.get("qualification") || null }) });
                  await refresh(task?.id); setNotice(`Updated ${person.name}'s role.`); }
                catch (e) { setError(message(e)); }
              }}>
              <span className="truncate text-sm">{person.name}<small className="block opacity-60">{person.email || person.id.slice(0, 12)}</small></span>
              <select className="select select-sm" name="role" defaultValue={person.role}>
                <option value="worker">Worker</option><option value="reviewer">Reviewer</option><option value="admin">Admin</option>
              </select>
              <input className="input input-sm" name="qualification" placeholder="Reviewer qualification" defaultValue={person.qualification || ""} />
              <button className="btn btn-sm" type="submit">Save role</button>
            </form>)}</div>
            <label className="block text-sm">Import task pack JSON<input className="file-input mt-1 w-full" type="file" accept=".json,application/json" onChange={async (event) => {
              const file = event.target.files?.[0]; if (!file) return;
              try { await request("/api/v1/packs", { method: "POST", headers: { "Content-Type": "application/json" }, body: await file.text() }); await refresh(); setNotice("Pack imported."); }
              catch (e) { setError(message(e)); }
            }} /></label>
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="input w-full" placeholder="Task code" value={newTask.code} onChange={(e) => setNewTask({ ...newTask, code: e.target.value })} />
              <input className="input w-full" placeholder="Task title" value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} />
              <select className="select w-full" value={newTask.pack} onChange={(e) => setNewTask({ ...newTask, pack: e.target.value })}>
                <option value="">Select pack</option>{packs.map((p) => <option key={`${p.id}:${p.version}`} value={`${p.id}:${p.version}`}>{p.title} · {p.version}</option>)}
              </select>
              <select className="select w-full" value={newTask.assignee} onChange={(e) => setNewTask({ ...newTask, assignee: e.target.value })}>
                <option value="">Select worker</option>{users.filter((p) => p.role === "worker").map((p) => <option key={p.id} value={p.id}>{p.name} · {p.email || p.id.slice(0, 8)}</option>)}
              </select>
              <select className="select w-full" value={newTask.reviewer} onChange={(e) => setNewTask({ ...newTask, reviewer: e.target.value })}>
                <option value="">Select qualified reviewer</option>{users.filter((p) => p.role === "reviewer" && p.qualification).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.qualification}</option>)}
              </select>
            </div>
            <div className="card-actions justify-end"><button className="btn" onClick={async () => {
              const selected = packs.find((p) => `${p.id}:${p.version}` === newTask.pack); if (!selected) return;
              try { const created = await request<LiveTask>("/api/v1/tasks", { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code: newTask.code, title: newTask.title, packId: selected.id, packVersion: selected.version,
                  assigneeId: newTask.assignee, reviewerId: newTask.reviewer }) });
                await refresh(created.id); setNotice("Task assigned."); } catch (e) { setError(message(e)); }
            }}>Assign task</button></div>
          </div></div>}

          <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
            <div className="card card-border h-fit bg-base-100"><div className="card-body">
              <h2 className="card-title">Tasks</h2>
              {tasks.length === 0 && <p className="text-sm">No tasks assigned yet.</p>}
              {tasks.map((item) => <button key={item.id} className={`btn justify-start text-left ${task?.id === item.id ? "btn-primary" : ""}`}
                onClick={() => void selectTask(item.id).catch((e) => setError(message(e)))}>{item.code} · {item.state}</button>)}
            </div></div>

            {task && pack && <div className="space-y-4">
              <div className="card card-border bg-base-100"><div className="card-body">
                <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="card-title">{task.title}</h2><span className="badge">{task.state} · v{task.version}</span></div>
                <p className="text-sm">{pack.title} · v{pack.version}</p>
                {task.synthetic && <div role="alert" className="alert alert-warning">Synthetic task data. This is not an official organizer checklist.</div>}
                <div className="flex flex-wrap gap-2">{pack.steps.sort((a, b) => a.order - b.order).map((step) =>
                  <span className={`badge ${step.id === task.currentStepId ? "badge-primary" : "badge-outline"}`} key={step.id}>{step.title}: {task.stepStatus[step.id]}</span>)}</div>
              </div></div>

              {identity.role === "worker" && <div className="card card-border bg-base-100"><div className="card-body space-y-3">
                <h2 className="card-title">{currentStep?.title || task.currentStepId}</h2>
                <p className="text-sm">{currentStep?.instruction}</p>
                <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault();
                  if (note.trim()) { void act("/turns", { text: note.trim(), evidenceId: transcriptEvidenceId || undefined, lang: "hi-IN" });
                    setNote(""); setTranscriptEvidenceId(""); } }}>
                  <input className="input w-full" placeholder="Speak or type an observation" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button className="btn" disabled={busy || !note.trim()}>Record note</button>
                </form>
                {task.evidence.some((e) => e.type === "audio" && !e.transcript) && <select className="select w-full" value={transcriptEvidenceId}
                  onChange={(event) => setTranscriptEvidenceId(event.target.value)}>
                  <option value="">Typed note without an audio clip</option>
                  {task.evidence.filter((e) => e.type === "audio" && !e.transcript).map((e) => <option key={e.id} value={e.id}>Attach typed transcript to {e.label} · {e.id.slice(-6)}</option>)}
                </select>}
                <div className="flex flex-wrap gap-2"><button className={`btn ${recording ? "btn-error" : ""}`} onClick={() => void toggleRecording()} disabled={busy}>
                  {recording ? "Stop recording" : "Record voice"}</button>
                  <label className="text-sm">Photo or document<input className="file-input mt-1 w-full" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={(event) => { const file = event.target.files?.[0]; if (file) void capture(file, file.type === "application/pdf" ? "document" : "photo"); event.target.value = ""; }} /></label></div>
                <div className="card-actions justify-end"><button className="btn" disabled={busy || pending > 0}
                  onClick={() => void act(`/steps/${task.currentStepId}/complete`)}>Complete step</button></div>
              </div></div>}

              <div className="card card-border bg-base-100"><div className="card-body">
                <h2 className="card-title">Evidence and values</h2>
                <div className="space-y-2">{task.evidence.map((item) => <div key={item.id} className="rounded-lg border p-2 text-sm">
                  <div className="flex flex-wrap gap-2"><strong>{item.label}</strong><span className="badge badge-outline">{item.type}</span>
                    <span className="badge badge-outline">{item.quality}</span><span className="badge badge-outline">{item.status}</span></div>
                  <div className="text-xs opacity-60">{item.id} · {item.stepId}</div>
                  {item.transcript && <p>{item.transcript}</p>}
                  {item.dataUrl && item.type === "photo" && <img src={item.dataUrl} alt={item.label} className="mt-2 max-h-48 rounded object-contain" />}
                  {item.dataUrl && item.type === "audio" && <audio className="mt-2 w-full" controls src={item.dataUrl} />}
                  {item.type === "document" && <button className="btn btn-xs mt-2" onClick={() => void download(`/api/v1/tasks/${task.id}/evidence/${item.id}/file`, item.label).catch((e) => setError(message(e)))}>Open document</button>}
                  {identity.role === "worker" && item.type === "photo" && item.stepId === task.currentStepId &&
                    <label className="mt-2 block text-xs">Retake photo<input className="file-input file-input-sm mt-1 w-full" type="file" accept="image/png,image/jpeg,image/webp"
                      onChange={(event) => { const file = event.target.files?.[0]; if (file) void capture(file, "photo", item.id); event.target.value = ""; }} /></label>}
                </div>)}</div>
                <div className="space-y-3">{pack.fields.map((field) => {
                  const state = task.fields[field.id];
                  const usable = task.evidence.filter((e) => e.stepId === field.stepId && e.status === "ready" && !["blurred", "dark", "glare", "unreadable"].includes(e.quality));
                  const fieldCandidates = candidates[field.id] || [];
                  return <div key={field.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center gap-2"><strong>{field.label}</strong><span className="badge badge-outline">{state?.state || "missing"}</span>
                      <span>{state?.value ?? "—"} {state?.unit}</span></div>
                    {identity.role === "worker" && <div className="mt-2 flex flex-wrap gap-2">
                      <input className="input input-sm" placeholder="Value from evidence" value={fieldEntry[field.id] || ""}
                        onChange={(e) => setFieldEntry({ ...fieldEntry, [field.id]: e.target.value })} />
                      <select className="select select-sm" id={`proof-${field.id}`} defaultValue=""><option value="">Choose proof</option>
                        {usable.map((e) => <option key={e.id} value={e.id}>{e.label} · {e.id.slice(-6)}</option>)}</select>
                      <button className="btn btn-sm" disabled={busy || !usable.length} onClick={() => {
                        const selected = (document.getElementById(`proof-${field.id}`) as HTMLSelectElement).value;
                        if (selected) void enterField(field.id, selected, field.type, field.unit);
                      }}>Add from proof</button>
                    </div>}
                    {fieldCandidates.map((candidate) => <div key={candidate.id} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      <span>{candidate.value} {field.unit} · {candidate.evidenceId.slice(-6)} · {candidate.status}</span>
                      {identity.role === "worker" && candidate.status === "proposed" &&
                        <button className="btn btn-xs" disabled={busy} onClick={() => void act(`/fields/${field.id}/confirm`, { candidateId: candidate.id })}>Confirm</button>}
                    </div>)}
                  </div>;
                })}</div>
              </div></div>

              {task.conflicts.some((c) => !c.resolved) && <div className="card card-border bg-base-100"><div className="card-body">
                <h2 className="card-title">Conflicting sources</h2>
                {task.conflicts.filter((c) => !c.resolved).map((conflict) => <div key={conflict.id} className="space-y-2">
                  <strong>{conflict.fieldId}</strong><div className="flex flex-wrap gap-2">{conflict.values.map((v) =>
                    <button className="btn btn-sm" key={v.candidateId} disabled={busy}
                      onClick={() => void act(`/conflicts/${conflict.id}/resolve`, { candidateId: v.candidateId })}>
                      Accept {v.value} from {v.evidenceId.slice(-6)}</button>)}</div></div>)}
              </div></div>}

              <div className="card card-border bg-base-100"><div className="card-body">
                <h2 className="card-title">Validation and handoff</h2>
                {failures.length ? failures.map((rule) => <p key={rule.ruleId} className="text-sm">⚠ {rule.reason}</p>) : <p className="text-sm">No blocking rule failures.</p>}
                {task.escalations.map((e) => <p key={e.id} className="text-sm">Escalated: {e.workerRequest} · {e.status}</p>)}
                <div className="card-actions justify-end">
                  {identity.role === "worker" && <button className="btn btn-primary" disabled={busy || pending > 0 || !!failures.length || task.state === "Expert Review" || task.state === "Reviewed"}
                    onClick={() => void act("/submit")}>Submit for review</button>}
                  {(task.state === "Expert Review" || task.state === "Reviewed") && <>
                    <button className="btn" onClick={() => void download(`/api/v1/tasks/${task.id}/dossier.json`, `${task.code}.json`).catch((e) => setError(message(e)))}>JSON</button>
                    <button className="btn" onClick={() => void download(`/api/v1/tasks/${task.id}/dossier.pdf`, `${task.code}.pdf`).catch((e) => setError(message(e)))}>PDF</button>
                  </>}
                </div>
              </div></div>

              {identity.role === "reviewer" && task.state === "Expert Review" && <div className="card card-border bg-base-100"><div className="card-body space-y-2">
                <h2 className="card-title">Expert conclusion</h2>
                <p className="text-sm">Signing as {identity.name} · {identity.qualification || "Qualification missing"}</p>
                <textarea className="textarea w-full" placeholder="Professional conclusion" value={reviewConclusion} onChange={(e) => setReviewConclusion(e.target.value)} />
                <textarea className="textarea w-full" placeholder="Remarks or reason for return" value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} />
                <div className="card-actions justify-end">
                  <button className="btn" disabled={busy || !reviewRemarks.trim()} onClick={() => void act("/review", { decision: "return", remarks: reviewRemarks })}>Return</button>
                  <button className="btn btn-primary" disabled={busy || !identity.qualification || !reviewConclusion.trim()}
                    onClick={() => void act("/review", { decision: "sign_off", remarks: reviewRemarks, conclusion: reviewConclusion })}>Sign off</button>
                </div>
              </div></div>}
            </div>}
          </div>
        </>}
      </div>
    </>
  );
}
