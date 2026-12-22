"use client";
import {TaskTalk} from "@/components/TaskTalk";
import { useState, useEffect, useRef } from "react";
import { ArrowRight, Check, Mic, Upload } from "lucide-react";
import {
  compilePack,
  organizerPacks,
  newAssignment,
  inspect,
  advance,
  slots,
  recordField,
  organizerIssue,
  type Pack,
  type Input,
} from "@/lib/organizer";
import { loadDraft, saveDraft } from "@/lib/idb";
import { loadReports } from "@/lib/load-reports";
import { workspaceId } from "@/lib/workspace-key";
import { analyzeFile } from "@/lib/image-quality";
import { openVoice } from "@/lib/liveVoice";
import { dataURL, localDictation } from "@/lib/clip";
import { recognize } from "@/lib/voice/companion";
import type { Task, Evidence } from "@/lib/types";
import "./organizer.css";

function download(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function Organizer() {
  const [bot,setBot]=useState("");
  const [selected, choose] = useState<Pack>(),
    [error, tell] = useState("");
  async function read(file: File) {
    tell("");
    try {
      if (file.size > 150000) throw Error("Choose a JSON file under 150 KB.");
      const pack = compilePack(JSON.parse(await file.text()));
      choose(pack);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Could not read this pack.");
    }
  }
  return (
    <div className="org">
      {selected ? (
        <Assignment pack={selected} bot={bot} back={() => {setBot("");choose(undefined)}} />
      ) : (
        <>
          <small>FIELD WORKSPACE</small>
          <h1>Task packs</h1>
          <p>
            Choose a checklist. Your progress is saved on this device after each
            step.
          </p>
          {organizerPacks.map((p) => (
            <section key={p.id}>
              <small>
                {p.synthetic ? "PRACTICE · " : ""}
                {p.organizer} · v{p.version}
              </small>
              <h2>{p.title}</h2>
              <p>
                {p.steps.length} step{p.steps.length === 1 ? "" : "s"} · {p.fields.length} field{p.fields.length === 1 ? "" : "s"} ·{" "}
                {p.calculations.length} calculation{p.calculations.length === 1 ? "" : "s"}
              </p>
              <div className="orgActions">
                {["Mira","Arin"].map(name=><button key={name} className="primaryPack" onClick={()=>{setBot(name);choose(p)}}>Talk to {name}</button>)}
                <button onClick={() => choose(p)}>
                  Open task <ArrowRight size={17} />
                </button>
                <button onClick={() => download(p.id, p.config)}>
                  Download pack
                </button>
              </div>
            </section>
          ))}
          <details>
            <summary>Test a different checklist</summary>
            <p>
              Download the example, edit its JSON and import one pack. Imported
              tasks run in memory only. Export your report before leaving.
              Shared review requires registration.
            </p>
            <label className="orgFile">
              <Upload size={18} />
              Import JSON
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void read(file);
                  e.target.value = "";
                }}
              />
            </label>
            {error && <p role="alert">{error}</p>}
          </details>
        </>
      )}
    </div>
  );
}

function Assignment({ pack: p, back,bot }: { bot:string;pack: Pack; back: () => void }) {
  const trusted = organizerPacks.includes(p);
  const [t, set] = useState(() => newAssignment(p)),
    [busy, wait] = useState(true),
    [notice, tell] = useState(""),
    [online, synced] = useState(!trusted);
  const [voice, enable] = useState(false),
    [listening, listen] = useState("");
  const connection = useRef<Awaited<ReturnType<typeof openVoice>> | null>(null);
  const abort = useRef<AbortController | null>(null);
  const closed = t.state === "Expert Review" || t.state === "Reviewed";
  const index = p.steps.findIndex((s) => s.id === t.currentStepId);
  const step = p.config.steps[index];
  const reviewing =
    closed || p.steps.every((s) => t.stepStatus[s.id] === "completed");
  const check = inspect(p, t),
    issue = organizerIssue(p, t);
  const problems = check.failures.filter((o) => o.stepId === step.id);
  useEffect(() => {
    let stopped = false;
    enable(localDictation());
    async function bounded<T,>(operation: Promise<T>) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          operation,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("Refresh timed out")), 6000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
    async function start() {
      if (trusted) {
        const draft = await bounded(loadDraft<Task>(p.id)).catch(() => undefined);
        if (stopped) return;
        if (draft?.packVersion === p.version) set(draft);
        try {
          const remote = (await bounded(loadReports(false))).find(
            (r) => r.task.id === p.id,
          )?.task;
          if (stopped) return;
          if (remote && remote.sharedVersion !== draft?.sharedVersion) {
            set(remote);
            await bounded(saveDraft(p.id, remote));
          }
          synced(true);
        } catch {
          if (stopped) return;
          tell(
            "Could not refresh review status. You can still save steps here. Reopen the task before submitting.",
          );
        }
      }
      if (!stopped) wait(false);
    }
    void start();
    return () => {
      stopped = true;
      abort.current?.abort();
      connection.current?.close();
    };
  }, [p, trusted]);

  function edit(id: string) {
    set({
      ...t,
      currentStepId: id,
      stepStatus: { ...t.stepStatus, [id]: "in-progress" },
    });
    tell("");
  }
  async function remember(next: Task) {
    set(next);
    if (trusted && !(await saveDraft(p.id, next)))
      tell("Could not save on this device. Keep this page open.");
  }
  async function next() {
    wait(true);
    tell("");
    try {
      await remember(advance(p, t));
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function withFile(
    task: Task,
    slot: ReturnType<typeof slots>[number],
    url: string,
    metrics?: Evidence["qualityMetrics"],
  ) {
    const e: Evidence = {
      ...slot,
      quality: "good",
      qualityMetrics: metrics,
      capturedAt: new Date().toISOString(),
      service: "worker-entry",
      version: 1,
      stepId: step.id,
      dataUrl: url,
    };
    return {
      ...task,
      evidence: [...task.evidence.filter((a) => a.id !== e.id), e],
    };
  }
  async function upload(slot: ReturnType<typeof slots>[number], file: File) {
    wait(true);
    tell("");
    try {
      if (slot.type === "audio") {
        if (
          !/^audio\/(webm|mp4|ogg|wav|mpeg)$/.test(file.type) ||
          !file.size ||
          file.size > 2400000
        )
          throw Error(
            "Choose a WAV, MP3, OGG, MP4 or WebM audio clip under 2.4 MB.",
          );
        set(withFile(t, slot, await dataURL(file)));
      } else {
        const result = await analyzeFile(file);
        if (result.metrics.verdict !== "good")
          throw Error("Retake the image. " + result.metrics.reason);
        set(withFile(t, slot, result.dataUrl, result.metrics));
      }
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function cancel() {
    abort.current?.abort();
    connection.current?.close();
    connection.current = null;
    listen("");
    wait(false);
  }
  async function dictate(f: Input) {
    const controller = new AbortController();
    abort.current = controller;
    wait(true);
    tell("");
    listen(f.id);
    try {
      const mic = await openVoice(
        () => {},
        async (blob) => {
          mic.close();
          try {
            const turn = await recognize(
              blob,
              "auto",
              "en",
              false,
              controller.signal,
            );
            if (controller.signal.aborted) return;
            if (!turn.text.trim()) throw Error();
            const spoken = turn.text.trim().replace(/[.।]$/, "");
            let updated = recordField(t, f, step.id, spoken);
            const slot = slots(f).find(
              (s) =>
                s.type === "audio" &&
                !updated.evidence.some((e) => e.id === s.id),
            );
            if (slot) updated = withFile(updated, slot, await dataURL(blob));
            if (!controller.signal.aborted) {
              set(updated);
              tell(
                "Check the transcript against your source before continuing.",
              );
            }
          } catch {
            if (!controller.signal.aborted)
              tell(
                "Could not hear that clearly. Try again or type your answer.",
              );
          } finally {
            if (!controller.signal.aborted) cancel();
          }
        },
        cancel,
      );
      if (controller.signal.aborted) {
        mic.close();
        return;
      }
      connection.current = mic;
      setTimeout(() => {
        if (connection.current === mic) cancel();
      }, 30000);
    } catch {
      if (!controller.signal.aborted) {
        cancel();
        tell("Microphone unavailable. Type your answer instead.");
      }
    }
  }
  async function submit() {
    if(!online){tell("Reopen the task to refresh report status before submission.");return}
    if (!trusted || closed || issue || busy) return;
    wait(true);
    tell("");
    try {
      const body = JSON.stringify({
        id: t.id,
        action: "submit",
        version: t.sharedVersion,
        task: t,
      });
      if (new Blob([body]).size > 3900000)
        throw Error(
          "Use smaller attachments. The total report limit is 3.9 MB.",
        );
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace": workspaceId,
        },
        body,
      });
      const result = await res.json();
      if (!res.ok)
        throw Error(result.error || "Check the report and try again.");
      await remember(result.task);
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if(bot)return <TaskTalk name={bot} p={p} t={t} busy={busy} notice={notice} remember={remember} upload={upload} submit={submit} back={back}/>;
  function fileView(e: Evidence) {
    return e.type === "audio" ? (
      <audio controls src={e.dataUrl} />
    ) : (
      <img src={e.dataUrl} alt={e.label} />
    );
  }
  return (
    <>
      <button disabled={busy} onClick={back}>
        ← Task packs
      </button>
      <header>
        <small>
          {trusted ? (p.synthetic ? "PRACTICE" : "ASSIGNED") : "LOCAL PREVIEW"}{" "}
          · {p.organizer} · v{p.version}
        </small>
        <h1>{p.title}</h1>
      </header>
      {!closed && t.changeRequest && (
        <p className="orgFlag">Reviewer request · {t.changeRequest.note}</p>
      )}
      {notice && (
        <p role="status" className="orgFlag">
          {notice}
        </p>
      )}
      {busy && !listening && <p role="status">Working…</p>}
      {reviewing ? (
        <section>
          <small>
            {closed
              ? t.state === "Reviewed"
                ? "APPROVED"
                : "AWAITING REVIEW"
              : "CHECK YOUR REPORT"}
          </small>
          <h2>
            {closed
              ? t.reviewer.remarks || "Submitted for review"
              : "Your observations"}
          </h2>
          {p.config.steps.map((s) => (
            <article key={s.id}>
              <div className="orgActions">
                <strong>{s.title}</strong>
                {!closed && (
                  <button disabled={busy} onClick={() => edit(s.id)}>
                    Edit {s.title}
                  </button>
                )}
              </div>
              {s.fields.map((f) => (
                <div key={f.id}>
                  <p>
                    {f.label} ·{" "}
                    <b>
                      {t.fields[f.id]?.value ?? "Not recorded"} {f.unit}
                    </b>
                  </p>
                  {t.fields[f.id] && (
                    <details>
                      <summary>View sources</summary>
                      {t.evidence
                        .filter((e) => e.id.startsWith(f.id + ":"))
                        .map((e) => (
                          <div key={e.id}>
                            {e.type === "note" ? e.transcript : fileView(e)}
                          </div>
                        ))}
                    </details>
                  )}
                </div>
              ))}
            </article>
          ))}
          {check.calculations.map((c) => (
            <article key={c.id}>
              <small>CALCULATED</small>
              <h3>
                {c.label} · {c.value ?? "Pending"} {c.unit}
              </h3>
              <p>
                {c.left} {c.op} {c.right}
              </p>
              {c.ids?.map((id) => (
                <small key={id}>
                  {t.evidence.find((e) => e.id === id)?.label}{" "}
                </small>
              ))}
            </article>
          ))}
          {check.alerts.map((a) => (
            <p className="orgFlag" key={a.ruleId}>
              For expert review · {a.reason}
            </p>
          ))}
          {issue && <p role="alert">{issue}</p>}
          <div className="orgActions">
            {!closed && trusted && (
              <button
                className="primaryPack"
                disabled={busy || !!issue || !online}
                onClick={submit}
              >
                {t.changeRequest ? "Resubmit" : "Submit"} for review{" "}
                <ArrowRight size={18} />
              </button>
            )}
            <button
              disabled={busy}
              onClick={() =>
                download(t.id + "-report", {
                  pack: p.config,
                  task: t,
                  results: check,
                })
              }
            >
              Export report JSON
            </button>
          </div>
        </section>
      ) : (
        <section>
          <small>
            STEP {index + 1} OF {p.steps.length}
          </small>
          <progress value={index + 1} max={p.steps.length} />
          <h2>{step.title}</h2>
          <p>{step.instruction}</p>
          {step.fields.map((f) => (
            <article key={f.id}>
              <label>
                {f.label}
                {f.unit ? " (" + f.unit + ")" : ""}
                {!f.required ? " · optional" : ""}
                {f.type === "choice" ? (
                  <select
                    disabled={busy}
                    value={String(t.fields[f.id]?.value ?? "")}
                    onChange={(e) =>
                      set(recordField(t, f, step.id, e.target.value))
                    }
                  >
                    <option value="">Choose one</option>
                    {f.choices?.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    disabled={busy}
                    type="text"
                    inputMode={f.type === "number" ? "decimal" : "text"}
                    maxLength={1500}
                    value={
                      t.evidence.find((e) => e.id === f.id + ":note")
                        ?.transcript ?? ""
                    }
                    onChange={(e) =>
                      set(recordField(t, f, step.id, e.target.value))
                    }
                  />
                )}
              </label>
              {voice &&
                f.type !== "choice" &&
                (listening === f.id ? (
                  <button onClick={cancel}>Stop listening</button>
                ) : (
                  <button disabled={busy} onClick={() => dictate(f)}>
                    <Mic size={16} /> Speak
                  </button>
                ))}
              {slots(f).map((slot) => {
                const e = t.evidence.find((a) => a.id === slot.id);
                return (
                  <div key={slot.id} className="orgSlot">
                    {e && fileView(e)}
                    <label className="orgFile">
                      <Upload size={16} />
                      {e ? "Replace" : "Attach"} {slot.label}
                      <input
                        disabled={busy}
                        type="file"
                        accept={
                          slot.type === "audio"
                            ? "audio/*"
                            : "image/jpeg,image/png,image/webp"
                        }
                        onChange={(ev) => {
                          const file = ev.target.files?.[0];
                          if (file) void upload(slot, file);
                          ev.target.value = "";
                        }}
                      />
                    </label>
                    {e && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          set({
                            ...t,
                            evidence: t.evidence.filter(
                              (a) => a.id !== slot.id,
                            ),
                          })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </article>
          ))}
          {problems.length > 0 && (
            <p aria-live="polite">{problems[0].reason}</p>
          )}
          {check.alerts
            .filter((o) => o.stepId === step.id)
            .map((a) => (
              <p className="orgFlag" key={a.ruleId}>
                {a.reason}
              </p>
            ))}
          <div className="orgActions">
            {index > 0 && (
              <button
                disabled={busy}
                onClick={() => edit(p.steps[index - 1].id)}
              >
                Back
              </button>
            )}
            <button
              className="primaryPack"
              disabled={busy || !!problems.length}
              onClick={next}
            >
              <Check size={17} />
              {index === p.steps.length - 1
                ? "Review report"
                : "Confirm and continue"}
            </button>
          </div>
        </section>
      )}
      <p>
        Record what you observe. Professional decisions stay with the reviewer.
      </p>
    </>
  );
}
