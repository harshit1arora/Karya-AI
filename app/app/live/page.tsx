"use client";

import { RoomInput } from "@/components/VoiceRoom";
import { Workspace,SpaceHeader } from "@/components/Workspace";
import { roleTasks } from "@/lib/role-tasks";
import { WorkerGuide, WorkProfile, ReportSummary } from "@/components/WorkerGuide";
import { useContext, useCallback, useEffect, useRef, useState } from "react";
import { enqueueCommand, queuedCommands, removeQueuedCommand, replaceQueuedCommand, type QueuedCommand } from "@/lib/idb";
import { ApiError, changedTasks, configured, download, executeQueued, mutate, request,
  upload, type LivePack, type LiveTask, type TaskVersion } from "@/lib/live-api";
import { workerLang } from "@/lib/voice/workspace";

type Identity = { id: string; name: string; role: "worker" | "reviewer" | "admin"; qualification?: string };
type PackSummary = Pick<LivePack, "id" | "version" | "title" | "synthetic">;
type Candidate = { id: string; evidenceId: string; value: string | number; status: string; confidence: number | null };
type UserSummary = { id: string; name: string; email?: string; role: "worker" | "reviewer" | "admin"; qualification?: string };

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Drafts live only for this mounted workspace. A late save can clear only its own key.
function useDraft<T>(key: string, empty: T) {
  const [entries, setEntries] = useState<Map<string, T>>(() => new Map());
  function update(value: T | ((old: T) => T)) {
    setEntries(previous => {
      const next = new Map(previous);
      next.set(key, typeof value === "function"
        ? (value as (old: T) => T)(previous.get(key) ?? empty) : value);
      return next;
    });
  }
  return [entries.get(key) ?? empty, update] as const;
}

export default function LiveWorkspace() {
  const profile = useContext(WorkProfile);
  const [details,showDetails]=useState(false);
  const [working,setWorking]=useState(false);
  const focus = profile?.profession ? roleTasks(profile.profession) : undefined;
  const [validation,setValidation] = useState<{id:string;version:number;ready:boolean}>();
  const [editing,setEditing] = useState("");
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
  const taskKey = JSON.stringify([identity?.id, task?.id]);
  const stepKey = JSON.stringify([taskKey, task?.currentStepId]);
  const reviewKey = JSON.stringify([taskKey, task?.version]);
  const [note, setNote] = useDraft(stepKey, "");
  const [transcriptEvidenceId, setTranscriptEvidenceId] = useDraft(stepKey, "");
  const [fieldEntry, setFieldEntry] = useDraft<Record<string, string>>(taskKey, {});
  const [reviewRemarks, setReviewRemarks] = useDraft(reviewKey, "");
  const [reviewConclusion, setReviewConclusion] = useDraft(reviewKey, "");
  const [returnStep, setReturnStep] = useDraft(reviewKey, "");
  const selection = useRef(0);
  const [switching, setSwitching] = useState(false);
  const locked = task?.state === "Reviewed" || task?.state === "Expert Review";
  const editable = identity?.role === "worker" && !locked;
  const taskPending = syncItems.some(item => item.taskId === task?.id);
  const [newTask, setNewTask] = useState({ code: "", title: "", pack: "", assignee: "", reviewer: "" });
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [companion, setCompanion] = useState<"Mira" | "Arin">();
  const character = companion ?? (profile?.character === "Arin" ? "Arin" : "Mira");
  const lang = workerLang(profile);

  const selectTask = useCallback(async (id: string) => {
    const ticket = ++selection.current;
    setSwitching(true);
    setError("");
    setNotice("");
    try {
      const next = await request<LiveTask>(`/api/v1/tasks/${id}`);
      const spec = await request<LivePack>(`/api/v1/packs/${encodeURIComponent(next.packId)}/${encodeURIComponent(next.packVersion)}`);
      if (ticket !== selection.current) return;
      setCandidates({});
      setEditing("");
      setTask(next);
      setPack(spec);
    } catch (e) {
      if (ticket === selection.current) setError(message(e));
    } finally {
      if (ticket === selection.current) setSwitching(false);
    }
  }, []);

  useEffect(() => {
    if (task) setTasks(rows => rows.map(row => row.id === task.id ? task : row));
  }, [task]);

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
    if (me.role==="worker" && focus) {
      const match = (t:LiveTask) => Number(focus.matches.test(t.title+" "+(packList.find(p=>p.id===t.packId&&p.version===t.packVersion)?.title??"")));
      taskList.sort((a,b)=>match(b)-match(a));
    }
    setIdentity(me); setPacks(packList); setTasks(taskList);
    setUsers(me.role === "admin" ? await request<UserSummary[]>("/api/v1/users") : []);
    const id = taskList.find(t=>t.id===selectedId)?.id ??
      taskList.find(t=>me.role==="reviewer" ? t.state==="Expert Review" : t.state==="In Progress" && t.reviewer.remarks)?.id ??
      taskList.find(t=>t.state==="Assigned" || t.state==="In Progress")?.id ?? taskList[0]?.id;
    if (id) await selectTask(id);
    else { setTask(null); setPack(null); }
    await refreshQueue(me.id);
  }, [selectTask,focus]);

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

  // Keep worker and reviewer screens in step: poll which tasks changed, then
  // refetch only those. Paused while this screen is mid-action or offline.
  const syncing = useRef(false);
  const syncState = useRef({ tasks, task, busy, switching, recording });
  syncState.current = { tasks, task, busy, switching, recording };
  useEffect(() => {
    if (!identity || !configured()) return;
    async function sync() {
      const s = syncState.current;
      if (syncing.current || s.busy || s.switching || s.recording || !navigator.onLine ||
          document.visibilityState !== "visible") return;
      syncing.current = true;
      try {
        const latest = await request<TaskVersion[]>("/api/v1/tasks/versions");
        const changed = changedTasks(s.tasks, latest);
        if (!changed.length) return;
        const fresh = syncState.current;
        if (fresh.busy || fresh.switching || fresh.recording) return;
        setTasks(await request<LiveTask[]>("/api/v1/tasks"));
        if (fresh.task && changed.includes(fresh.task.id)) {
          const next = await request<LiveTask>(`/api/v1/tasks/${fresh.task.id}`);
          setTask(current => current?.id === next.id && current.version < next.version ? next : current);
        }
      } catch { /* the next tick retries; actions still report their own errors */ }
      finally { syncing.current = false; }
    }
    const timer = setInterval(() => void sync(), 15000);
    const wake = () => void sync();
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => { clearInterval(timer); window.removeEventListener("focus", wake);
                   document.removeEventListener("visibilitychange", wake); };
  }, [identity]);

  useEffect(() => {
    const onOnline = () => { if (!busy && !switching) void replay(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // replay reads current state when the connection returns
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, task?.id, busy, switching]);

  useEffect(() => {
    const processing = task?.evidence.find((e) => e.status === "processing" && !e.supersededBy);
    if (!processing || !task || !editable || busy || switching || !navigator.onLine) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void mutate(task, `/evidence/${processing.id}/process`).then((next) => {
        if (!cancelled) setTask(current => current?.id === next.id && current.version <= next.version ? next : current);
      }).catch((e) => { if (!cancelled) setError(message(e)); });
    }, 4000);
    return () => {cancelled=true; clearTimeout(timer);};
  }, [task, editable, busy, switching]);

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

  async function act(path: string, body?: Record<string, unknown>): Promise<boolean> {
    if (!task || busy || switching || recording) return false;
    setError(""); setNotice("");
    const id = crypto.randomUUID();
    const command = { taskId: task.id, baseVersion: task.version, path, body };
    const finalAction = path === "/review" || path === "/submit";
    setBusy(true);
    try {
      if (finalAction && !navigator.onLine) throw new Error("Reconnect before submitting a decision or report.");
      if (!navigator.onLine) await queue(command, id);
      else {
        try {
          const updated = await mutate(task, path, body, id);
          setTask(current => current?.id === updated.id ? updated : current);
        } catch (e) {
          if (!(e instanceof TypeError) || finalAction) throw e;
          await queue(command, id);
        }
      }
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally { setBusy(false); }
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
                      voice: { stepId: task.currentStepId, file: blob, name, lang, character } };
    if (!navigator.onLine) {
      await queue(command, id);
      return;
    }
    setBusy(true); setError("");
    try {
      const withAudio = await upload(task, task.currentStepId, "audio", "Spoken note", blob, name, `${id}-upload`);
      setTask(withAudio);
      const evidenceId = withAudio.evidence[withAudio.evidence.length - 1]?.id;
      setTask(await mutate(withAudio, "/turns", { evidenceId, lang, character }, `${id}-turn`));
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
    if (!raw || (type === "boolean" && !["true","false"].includes(raw))) {
      setError("Enter a known value before adding this observation.");
      return;
    }
    const value = type === "number" ? Number(raw) : type === "boolean" ? raw === "true" : raw;
    if (type === "number" && !Number.isFinite(value)) { setError("Enter a valid number."); return; }
    if (await act("/fields", { fieldId, evidenceId, value, unit })) setFieldEntry((current) => ({ ...current, [fieldId]: "" }));
  }

  const currentStep = pack?.steps.find((step) => step.id === task?.currentStepId);
  const correctionStep = pack?.steps.find(s => s.id === task?.correction?.stepId);
  const incomplete = pack?.steps.filter(s => s.mandatory && task?.stepStatus[s.id] !== "completed") ?? [];
  const failures = task?.validation.filter((rule) => rule.result === "fail") ?? [];

  const hasDraft = !!note.trim() || Object.values(fieldEntry).some(x => !!x.trim());
  useEffect(() => {
    if (!task || !editable || task.readyForReview !== undefined) return;
    let cancelled = false;
    request<{taskVersion:number;readyForReview:boolean}>(`/api/v1/tasks/${task.id}/validation`)
      .then(result => {
        if (!cancelled) setValidation({id:task.id,version:result.taskVersion,ready:result.readyForReview});
      }).catch(e=>{if(!cancelled)setError(message(e))});
    return () => {cancelled=true};
  }, [task,editable]);
  const ready = task && (task.readyForReview ?? (validation?.id === task.id && validation.version === task.version && validation.ready));
  const showReport = locked || (ready && editing !== taskKey && !hasDraft);
  const needsFix = editable && (task?.correction || (task?.state==="In Progress" && task.reviewer.remarks));
  const onHome=identity?.role==="worker" && !working;
  const feedback=task?.correction?.resolved ? "" : needsFix && task?.reviewer.remarks;
  const refreshList=()=>{setError("");void refresh(task?.id).catch(e=>setError(message(e)))};
  const canSubmit = ready && !taskPending && !failures.length && !hasDraft && !recording;
  const immersive=working && editable && !details && !showReport && !!task && !!pack && identity?.role==="worker";
  async function recordNote(){
                  if (note.trim() && await act("/turns", { text: note.trim(), evidenceId: transcriptEvidenceId || undefined, lang, character })) {
                    setNote(""); setTranscriptEvidenceId("");
                  }
  }
  const audioSelect=task && task.evidence.some((e) => e.type === "audio" && !e.transcript) && <select className="select w-full" value={transcriptEvidenceId}
                  onChange={(event) => setTranscriptEvidenceId(event.target.value)}>
                  <option value="">Typed note without an audio clip</option>
                  {task.evidence.filter((e) => e.type === "audio" && !e.transcript).map((e) => <option key={e.id} value={e.id}>Attach typed transcript to {e.label} · {e.id.slice(-6)}</option>)}
                </select>;
  const room=immersive && task ? {
    back:()=>setWorking(false),details:()=>showDetails(true),
    notice:<>{error&&<p role="alert">{error}</p>}{notice&&<p>{notice}</p>}{feedback&&<p>{feedback}</p>}</>,
    composer:<>
      <div className="room-options">
        {audioSelect}
        <button disabled={busy||recording||switching} onClick={()=>showDetails(true)}>Check evidence</button>
        <button disabled={busy||recording||switching||taskPending||hasDraft||failures.some(r=>r.stepId===task.currentStepId)}
          onClick={()=>void act(`/steps/${task.currentStepId}/complete`)}>Complete step</button>
      </div>
      <RoomInput value={note} onText={setNote} send={()=>void recordNote()} disabled={busy||switching||recording}
        listening={recording} toggle={()=>void toggleRecording()} micDisabled={busy||switching}
        placeholder="Speak or type an observation" micLabel={recording?"Stop recording":"Record voice"} sendLabel="Record note"
        file={{label:"Photo or document",accept:"image/png,image/jpeg,image/webp,application/pdf",
          upload:file=>void capture(file,file.type==="application/pdf"?"document":"photo")}}/>
    </>
  }:undefined;
  return (
    <>
      <link rel="stylesheet" href="/daisyui.css" />
      <link rel="stylesheet" href="/assignment.css" />
      {onHome && identity ? <Workspace name={profile?.displayName || identity.name} profession={profile?.profession || "Other field work"} companion={character} change={setCompanion}
       label={task ? (pack?.synthetic?"Practice task":"Assigned task")+" / "+task.code:"Assignments"}
       title={switching?"Opening your assignment":task?.title || (error?"Unable to load your task":"No assignments yet")}
       status={switching || !task ? undefined : task.state==="Reviewed" ? "Approved" : locked ? "Submitted" : feedback ? "Changes requested" : showReport ? "Ready to submit" : undefined}
       description={switching?"Checking your progress...":!task?"New tasks from your coordinator will appear here.":locked?(task.state==="Reviewed"?(task.reviewer.remarks || "Review complete"):"Submitted for expert review"):feedback || (showReport?"Check your observations and evidence before submitting.":currentStep?.instruction || currentStep?.title || "Open your task to see what comes next.")}
       action={!task?"Check for assignments":locked?"View report":showReport?"Review report":feedback?"Fix observation":(task.state==="Assigned"?"Start":"Continue")+" with "+character}
       open={task?()=>{showDetails(false);setWorking(true)}:refreshList} disabled={busy||switching}
       steps={pack?.steps||[]} progress={task?.stepStatus} current={showReport?undefined:task?.currentStepId}
       notice={<>{error&&<p role="alert">{error}</p>}{pending>0&&<p role="status">{pending} changes waiting to sync. Open your task to check them.</p>}</>}>
       {tasks.length>1 && <label>Assignment <select value={task?.id||""} disabled={busy||switching} onChange={e=>void selectTask(e.target.value)}>{!task&&<option value="" disabled>Choose a task</option>}{tasks.map(t=><option key={t.id} value={t.id}>{t.code} / {t.title} / {t.state}</option>)}</select></label>}
       {task && <button onClick={refreshList} disabled={busy||switching}>Refresh assignments</button>}
      </Workspace> : <>
      {!room&&<SpaceHeader/>}
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {!room&&<>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h1 className="text-2xl font-semibold">{identity?.role==="worker"?"My assignments":"Assignment workspace"}</h1>
            <p className="text-sm opacity-70">{identity?.role==="worker"?profile?.profession:"Tasks and expert review"}</p></div>
          {identity?.role==="worker" && <button className="btn btn-sm" disabled={recording||busy||switching} onClick={()=>setWorking(false)}>Back to dashboard</button>}
          {details && editable && !showReport && <button className="btn btn-primary" disabled={busy||recording||switching} onClick={()=>showDetails(false)}>Return to Copilot</button>}
        </div>

        {!configured() && <div role="alert" className="alert alert-warning">The backend URL is not configured for this deployment yet.</div>}
        {error && <div role="alert" className="alert alert-error break-all">{error}</div>}
        {notice && <div role="status" className="alert alert-info">{notice}</div>}

        {configured() && !identity && !error && <p className="text-sm opacity-70">Loading your assignments...</p>}

        </>}
          {identity?.role==="worker" && <WorkerGuide room={room} profile={profile} task={task} pack={pack} recording={recording} busy={busy || switching} report={!!showReport}
                                       character={character} onCharacter={setCompanion} />}
        {identity && !room && <>
          <div className="flex flex-wrap items-center gap-2">
            {identity.role!=="worker" && <span className="badge badge-outline">{identity.name} · {identity.role}</span>}
            {(identity.role!=="worker" || pending>0 || !navigator.onLine) && <><span className={`badge ${typeof navigator !== "undefined" && navigator.onLine ? "badge-success" : "badge-warning"}`}>{typeof navigator !== "undefined" && navigator.onLine ? "Online" : "Offline"}</span>
            <span className={`badge ${pending ? "badge-warning" : "badge-success"}`}>{pending} pending sync</span>
            <button className="btn btn-sm" onClick={() => void replay()} disabled={busy || switching || recording || !navigator.onLine || !pending}>Sync now</button></>}
            <button className="btn btn-sm" onClick={() => {
              setError("");
              void refresh(task?.id).catch(e => setError(message(e)));
            }} disabled={busy || switching || recording}>Refresh</button>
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

          <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] assignment-grid">
            <div className="card card-border h-fit bg-base-100"><div className="card-body">
              <h2 className="card-title">Tasks</h2>
              {identity.role==="worker" && focus && <p className="text-sm">{focus.tip}</p>}
              {tasks.length === 0 && <p className="text-sm">No tasks assigned yet.</p>}
              {tasks.map((item) => <button key={item.id} disabled={busy || recording} aria-pressed={task?.id===item.id} className={`btn justify-start text-left ${task?.id === item.id ? "btn-primary" : ""}`}
                onClick={() => void selectTask(item.id).catch((e) => setError(message(e)))}>{identity.role==="worker" && focus ? <span className="whitespace-normal">{item.title}<br/>{item.code} · {item.state}</span> : <>{item.code} · {item.state}</>}</button>)}
            </div></div>

            {switching && <p role="status">Opening task…</p>}
            {task && pack && !switching && <fieldset key={task.id} disabled={busy} className="min-w-0 space-y-4 assignment-body rb-live">
              <div className="card card-border bg-base-100"><div className="card-body">
                <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="card-title">{task.title}</h2><span className="badge">{task.state} · v{task.version}</span></div>
                <p className="text-sm">{pack.title} · v{pack.version}</p>
                {needsFix && !task.correction && <div role="status" className="alert alert-warning">Changes requested · {task.reviewer.remarks}</div>}
                {task.correction && <div role="status" className="rounded-lg border border-amber-500 p-3">
                  <strong>{task.correction.resolved ? "Correction ready for review" : "Changes requested"} · {correctionStep?.title}</strong>
                  <p>{task.reviewer.remarks}</p>
                  {!task.correction.resolved && editable && <p>{task.correction.changed
                    ? "Check your update and complete this step."
                    : "Update the observation or replace the evidence below."}</p>}
                </div>}
                {locked && <div role="status" className="rounded-lg border p-3">
                  <strong>{task.state === "Reviewed" ? "Review complete" : "Submitted for expert review"}</strong>
                  {task.state === "Reviewed" && <>
                    <p>{task.reviewer.name} {task.reviewer.signedAt && new Date(task.reviewer.signedAt).toLocaleString()}</p>
                    <p>{task.reviewer.conclusion}</p><p>{task.reviewer.remarks}</p>
                  </>}
                </div>}
                {task.synthetic && <div role="alert" className="alert alert-warning">Synthetic task data. This is not an official organizer checklist.</div>}
                <details><summary>Checklist progress</summary><div className="flex flex-wrap gap-2">{[...pack.steps].sort((a, b) => a.order - b.order).map((step) =>
                  <span className={`badge ${step.id === task.currentStepId ? "badge-primary" : "badge-outline"}`} key={step.id}>{step.title}: {task.stepStatus[step.id]}</span>)}</div></details>
              </div></div>

              {(showReport || identity.role!=="worker") && <ReportSummary task={task} pack={pack} />}
              {editable && showReport && <button className="btn btn-sm" onClick={()=>setEditing(taskKey)}>Edit observations</button>}
              {editable && !showReport && <div className="card card-border bg-base-100"><div className="card-body space-y-3">
                <h2 className="card-title">{currentStep?.title || task.currentStepId}</h2>
                {currentStep?.evidenceRequired?.filter(r=>r.min>0).map(r=><p key={r.type+r.label}>Required · {r.label} ({r.min} {r.type})</p>)}
                {failures.filter(r=>r.stepId===task.currentStepId).map(r=><p className="assignment-issue" key={r.ruleId}>{r.reason}</p>)}
                {task.messages.length>0 && <div role="log" className="space-y-2">
                  {task.messages.filter(m=>!m.stepId || m.stepId===task.currentStepId).slice(-6).map(m=><p key={m.id}>
                    <strong>{m.role==="worker"?"You":"Copilot"}</strong> · {m.text}
                  </p>)}
                </div>}
                <form className="flex flex-col gap-2 sm:flex-row" onSubmit={async (event) => {
                  event.preventDefault();
                  await recordNote();
                }}>
                  <input className="input w-full" placeholder="Speak or type an observation" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button className="btn" disabled={busy || !note.trim()}>Record note</button>
                </form>
                {audioSelect}
                <div className="flex flex-wrap gap-2"><button className={`btn ${recording ? "btn-error" : ""}`} onClick={() => void toggleRecording()} disabled={busy}>
                  {recording ? "Stop recording" : "Record voice"}</button>
                  <label className="text-sm">Photo or document<input className="file-input mt-1 w-full" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={(event) => { const file = event.target.files?.[0]; if (file) void capture(file, file.type === "application/pdf" ? "document" : "photo"); event.target.value = ""; }} /></label></div>

              </div></div>}

              <div className="card card-border bg-base-100"><div className="card-body">
                <h2 className="card-title">Attached evidence</h2>{!task.evidence.length&&<p>No sources attached yet.</p>}
                <div className="rb-files">{task.evidence.map((item) => <div key={item.id} id={"proof-"+item.id} className="rounded-lg border p-2 text-sm">
                  <div className="flex flex-wrap gap-2"><strong>{item.label}</strong><span className="badge badge-outline">{item.type}</span>
                    <span className="badge badge-outline">{item.quality}</span><span className="badge badge-outline">{item.status}</span></div>
                  <small>{pack.steps.find(step=>step.id===item.stepId)?.title||item.stepId} · {item.id.slice(-6)}</small>
                  {item.supersededBy&&<p>Replaced by a newer source</p>}
                  {item.transcript && <p>{item.transcript}</p>}
                  {item.dataUrl && item.type === "photo" && <img src={item.dataUrl} alt={item.label} className="mt-2 max-h-48 rounded object-contain" />}
                  {item.dataUrl && item.type === "audio" && <audio className="mt-2 w-full" controls src={item.dataUrl} />}
                  {["photo","audio","document"].includes(item.type) && <button className="btn btn-xs mt-2" onClick={() => void download(`/api/v1/tasks/${task.id}/evidence/${item.id}/file`, item.label).catch((e) => setError(message(e)))}>
                    {item.type === "document" ? "Open document" : "Download original " + item.type}
                  </button>}
                  {editable && !showReport && !item.supersededBy && item.type === "photo" && item.stepId === task.currentStepId &&
                    <label className="mt-2 block text-xs">Retake photo<input className="file-input file-input-sm mt-1 w-full" type="file" accept="image/png,image/jpeg,image/webp"
                      onChange={(event) => { const file = event.target.files?.[0]; if (file) void capture(file, "photo", item.id); event.target.value = ""; }} /></label>}
                </div>)}</div>
                {!showReport&&<div className="space-y-3">{pack.fields.filter(field=>!editable || showReport || editing===taskKey || needsFix || field.stepId===task.currentStepId || (task.stepStatus[field.stepId]==="completed" && failures.some(r=>r.stepId===field.stepId))).map((field) => {
                  const state = task.fields[field.id];
                  const usable = task.evidence.filter((e) => !e.supersededBy && e.stepId === field.stepId && e.status === "ready" && !["blurred", "dark", "glare", "unreadable"].includes(e.quality));
                  const fieldCandidates = candidates[field.id] || [];
                  return <div key={field.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center gap-2"><strong>{field.label}</strong><span className="badge badge-outline">{state?.state || "missing"}</span>
                      <span>{typeof state?.value === "boolean" ? (state.value ? "Yes" : "No") : state?.value ?? "—"} {state?.unit}</span></div>
                    {editable && !showReport && field.sourceKind !== "calculated" && <div className="mt-2 flex flex-wrap gap-2">
                      {field.type==="boolean" ?
                      <select aria-label={field.label} className="select select-sm" value={fieldEntry[field.id] || ""}
                        onChange={e=>setFieldEntry({...fieldEntry,[field.id]:e.target.value})}>
                        <option value="">Unknown · choose an answer</option>
                        <option value="true">Yes</option><option value="false">No</option>
                      </select> :
                      <input aria-label={field.label} className="input input-sm" placeholder="Value from evidence" value={fieldEntry[field.id] || ""}
                        onChange={(e) => setFieldEntry({ ...fieldEntry, [field.id]: e.target.value })} />}
                      <select aria-label={"Proof for "+field.label} className="select select-sm" id={`proof-${field.id}`} defaultValue=""><option value="">Choose proof</option>
                        {usable.map((e) => <option key={e.id} value={e.id}>{e.label} · {e.id.slice(-6)}</option>)}</select>
                      <button className="btn btn-sm" disabled={busy || !usable.length || !fieldEntry[field.id]?.trim()} onClick={() => {
                        const selected = (document.getElementById(`proof-${field.id}`) as HTMLSelectElement).value;
                        if (selected) void enterField(field.id, selected, field.type, field.unit);
                        else setError("Choose the supporting evidence first.");
                      }}>Add from proof</button>
                    </div>}
                    {!showReport && fieldCandidates.map((candidate) => <div key={candidate.id} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      <span>{String(candidate.value)} {field.unit} · {candidate.evidenceId.slice(-6)} · {candidate.status}</span>
                      {editable && !showReport && candidate.status === "proposed" &&
                        <button className="btn btn-xs" disabled={busy} onClick={() => void act(`/fields/${field.id}/confirm`, { candidateId: candidate.id })}>Confirm</button>}
                    </div>)}
                  </div>;
                })}</div>}
              </div></div>

              {editable && task.conflicts.some((c) => !c.resolved) && <div className="card card-border bg-base-100"><div className="card-body">
                <h2 className="card-title">Conflicting sources</h2>
                {task.conflicts.filter((c) => !c.resolved).map((conflict) => <div key={conflict.id} className="space-y-2">
                  <strong>{conflict.fieldId}</strong><div className="flex flex-wrap gap-2">{conflict.values.map((v) =>
                    <button className="btn btn-sm" key={v.candidateId} disabled={busy}
                      onClick={() => void act(`/conflicts/${conflict.id}/resolve`, { candidateId: v.candidateId })}>
                      Accept {String(v.value)} from {v.evidenceId.slice(-6)}</button>)}</div></div>)}
              </div></div>}

              <div className="card card-border bg-base-100"><div className="card-body">
                <h2 className="card-title">{showReport?"Review and handoff":"Next action"}</h2>
                {editable && !showReport && !ready && <div className="card-actions justify-end"><button className="btn btn-primary" disabled={busy || recording || taskPending || hasDraft || failures.some(r=>r.stepId===task.currentStepId)}
                  onClick={() => void act(`/steps/${task.currentStepId}/complete`)}>Complete step</button></div>}
                {editable && ready && !showReport && <button className="btn btn-primary" disabled={hasDraft} onClick={()=>setEditing("")}>Review report</button>}
                {failures.length ? failures.filter(r=>!editable || !r.stepId || task.stepStatus[r.stepId]==="completed").map((rule) => <p key={rule.ruleId} className="text-sm">⚠ {rule.reason}</p>) : <p className="text-sm">No blocking rule failures.</p>}
                {task.escalations.map((e) => <p key={e.id} className="text-sm">Escalated: {e.workerRequest} · {e.status}</p>)}
                <div className="card-actions justify-end">
                  {editable && <>
                    {incomplete.length>0 && <p>{incomplete.length} required step{incomplete.length===1?"":"s"} remaining.</p>}
                    {hasDraft && <p>Save or clear unsaved entries first.</p>}
                    {taskPending && <p>Sync pending changes before submission.</p>}
                    {showReport && <button className="btn btn-primary" disabled={busy || !canSubmit}
                      onClick={() => void act("/submit")}>{needsFix ? "Resubmit for review" : "Submit for review"}</button>}
                  </>}
                  {(task.state === "Expert Review" || task.state === "Reviewed") && <>
                    <button className="btn" onClick={() => void download(`/api/v1/tasks/${task.id}/dossier.json`, `${task.code}.json`).catch((e) => setError(message(e)))}>JSON</button>
                    <button className="btn" onClick={() => void download(`/api/v1/tasks/${task.id}/dossier.pdf`, `${task.code}.pdf`).catch((e) => setError(message(e)))}>PDF</button>
                  </>}
                </div>
              </div></div>

              {identity.role === "reviewer" && task.state === "Expert Review" && <div className="card card-border bg-base-100"><div className="card-body space-y-2">
                <h2 className="card-title">Expert conclusion</h2>
                <p className="text-sm">Signing as {identity.name} · {identity.qualification || "Qualification missing"}</p>
                <textarea aria-label="Professional conclusion" className="textarea w-full" placeholder="Professional conclusion" value={reviewConclusion} onChange={(e) => setReviewConclusion(e.target.value)} />
                <label>Step to correct
                  <select className="select w-full" value={returnStep} onChange={e=>setReturnStep(e.target.value)}>
                    <option value="">Choose a step if returning this report</option>
                    {pack.steps.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}
                  </select>
                </label>
                <textarea aria-label="Remarks or reason for return" className="textarea w-full" placeholder="Remarks or reason for return" value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} />
                <div className="card-actions justify-end">
                  <button className="btn" disabled={busy || !returnStep || !reviewRemarks.trim()} onClick={() => void act("/review", { decision: "return", stepId:returnStep, remarks: task.readyForReview===undefined ? (pack.steps.find(s=>s.id===returnStep)?.title+" · "+reviewRemarks) : reviewRemarks })}>Return</button>
                  <button className="btn btn-primary" disabled={busy || !identity.qualification || !reviewConclusion.trim()}
                    onClick={() => {
                      if (window.confirm("Sign off "+task.code+" · "+task.title+"? This locks the report."))
                        void act("/review", { decision: "sign_off", remarks: reviewRemarks, conclusion: reviewConclusion });
                    }}>Sign off</button>
                </div>
              </div></div>}
            </fieldset>}
          </div>
        </>}
      </div>
      </>}
    </>
  );
}
