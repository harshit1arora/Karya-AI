"use client";

import { createContext, useEffect, useRef, useState } from "react";
import {ReportBanner} from "./ReportBook";
import { VoiceRoom } from "./VoiceRoom";
import { MessageCircle, ListChecks, Volume2 } from "lucide-react";
import type { Profile } from "@/lib/professions";
import type { LiveTask, LivePack } from "@/lib/live-api";
import { playbackShape } from "@/lib/articulation";
import type { Articulation } from "@/lib/portrait";
import { MUTE_KEY, companionSpeech, workerLang } from "@/lib/voice/workspace";
import { Companion } from "./Companion";

export const WorkProfile = createContext<Profile | null>(null);

type Line = { key: string; text: string };

// 0.05 s of silent 8 kHz mono WAV, used only to unlock audio on the first tap.
const SILENCE = "data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";

export function WorkerGuide({
  profile,
  task,
  pack,
  recording,
  busy,
  report,
  character,
  onCharacter, room,
}: {
  profile: Profile | null;
  task: LiveTask | null;
  pack: LivePack | null;
  recording: boolean;
  busy: boolean;
  report: boolean;
  character?: string;
  room?: { back:()=>void; details:()=>void; composer:React.ReactNode; notice:React.ReactNode };
  onCharacter?: (name: "Mira" | "Arin") => void;
}) {
  const [choice, choose] = useState<string>();
  const name =
    character ?? choice ?? (profile?.character === "Arin" ? "Arin" : "Mira");
  const mouth = useRef<Articulation>({ open: 0, round: 0 });
  const step = pack?.steps.find((s) => s.id === task?.currentStepId);
  const issue = task?.validation.find(
    (r) => r.result === "fail" && r.stepId === step?.id,
  );
  const done = Object.values(task?.stepStatus ?? {}).filter(
    (v) => v === "completed",
  ).length;
  const instruction =
    (profile?.language === "Hindi" && step?.instructionHi) || step?.instruction;
  // Mira or Arin's latest answer to this step, until the worker has confirmed what it read back.
  const latest = task?.messages.filter((m) => m.role === "copilot").at(-1);
  const answered =
    latest?.kind === "confirmation" &&
    (latest.meta?.extracted ?? []).every(
      (x) => task?.fields[x.fieldId]?.state === "confirmed",
    );
  const reply =
    latest && latest.stepId === step?.id && !answered ? latest : undefined;
  const editable =
    !!task && task.state !== "Reviewed" && task.state !== "Expert Review";
  const hint = !task
    ? "Your coordinator assigns work here. Refresh to check for a new task."
    : task.state === "Reviewed"
      ? "Your expert has reviewed the report. Read their conclusion below."
      : task.state === "Expert Review"
        ? "Your report is with the expert. Refresh to check for feedback."
        : report
          ? "Check the readings and their sources before sending your report."
          : recording
            ? "Listening. Stop recording when you finish."
            : reply
              ? reply.text
              : task.correction && !task.correction.resolved
                ? "Your reviewer requested a correction. Check the feedback below."
                : issue?.reason ||
                  instruction ||
                  "Check your evidence and complete this step.";

  // ---- Voice -------------------------------------------------------------
  const [muted, mute] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const playing = useRef<{ stop: () => void } | null>(null);
  // iPhone Safari only lets a page play sound from an element that first
  // played during a tap. Unlock one element on the first tap and reuse it,
  // so replies that arrive after a network round trip can still be heard.
  const player = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const unlock = () => {
      if (player.current) return;
      const a = new Audio(SILENCE);
      a.setAttribute("playsinline", "");
      player.current = a;
      void a.play().then(() => a.pause()).catch(() => undefined);
    };
    document.addEventListener("pointerdown", unlock, { once: true, capture: true });
    return () => document.removeEventListener("pointerdown", unlock, { capture: true });
  }, []);
  useEffect(() => mute(localStorage.getItem(MUTE_KEY) === "1"), []);
  // What the companion would say now: a new reply, or the step it just moved to.
  const line: Line | null = !editable
    ? null
    : reply
      ? { key: "reply:" + reply.id, text: reply.text }
      : step && instruction
        ? { key: "step:" + task!.id + ":" + step.id, text: step.title + ". " + instruction }
        : null;
  const heard = useRef<string | null>(null);
  function stop() {
    playing.current?.stop();
    playing.current = null;
  }
  function say(text: string) {
    stop();
    const controller = new AbortController();
    let audio: HTMLAudioElement | null = null;
    playing.current = {
      stop: () => {
        controller.abort();
        audio?.pause();
        mouth.current = { open: 0, round: 0 };
        setSpeaking(false);
      },
    };
    setVoiceNote("");
    void (async () => {
      try {
        const { url, cues } = await companionSpeech(
          text,
          workerLang(profile),
          name,
          profile?.voice,
          controller.signal,
        );
        const a = player.current ?? new Audio();
        a.src = url;
        audio = a;
        a.onended = () => playing.current?.stop();
        await a.play();
        setSpeaking(true);
        const tick = () => {
          if (controller.signal.aborted || a.paused || a.ended) return;
          mouth.current = { ...playbackShape(cues, a.currentTime), at: a.currentTime, duration: a.duration };
          requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        if (!controller.signal.aborted)
          setVoiceNote(
            e instanceof DOMException && e.name === "NotAllowedError"
              ? `Tap Hear ${name} to listen.`
              : "Voice is unavailable right now. Read the message above.",
          );
        setSpeaking(false);
      }
    })();
  }
  useEffect(() => {
    // The first line on screen is not spoken: browsers block audio before a tap,
    // and the worker has already seen it. Later replies and steps are spoken.
    if (heard.current === null) {
      if (!task || !pack) return;
      heard.current = line?.key ?? "";
      return;
    }
    if (!line || line.key === heard.current) return;
    heard.current = line.key;
    if (!muted && !recording) say(line.text);
    // say reads the latest profile and name; only a new line should trigger it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line?.key]);
  useEffect(() => {
    if (recording) stop();
  }, [recording]);
  useEffect(() => stop, []);
  function toggleMute() {
    const next = !muted;
    mute(next);
    localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    if (next) stop();
  }

  const [chat,showChat]=useState(false);
  if(room && task && pack) return <VoiceRoom name={name} profession={profile?.profession} mouth={mouth}
    title={task.title} step={step?.title||task.state} progress={done} total={pack.steps.length}
    speaking={speaking} listening={recording} busy={busy} locked={busy||recording}
    muted={muted} toggleMute={toggleMute} back={room.back} backLabel="Back to dashboard"
    onSwitch={next=>{stop();if(onCharacter)onCharacter(next);else choose(next)}}
    caption={speaking&&line?line.text:hint}
    settings={<a href="/app/profile">Profile and preferences</a>}
    notice={<div className="room-notices">{voiceNote&&<p>{voiceNote}</p>}{room.notice}</div>}
    panelTitle={chat?"Conversation":undefined} closePanel={()=>showChat(false)}
    panel={<div className="room-log" role="log">
      {!task.messages.length&&<p>{hint}</p>}
      {task.messages.map((m,i)=><p key={i} data-worker={m.role==="worker"}>{m.role==="worker"?"You":"Copilot"} · {m.text}</p>)}
    </div>}
    tools={<>
      <button aria-pressed={chat} onClick={()=>showChat(!chat)}><MessageCircle/>Chat</button>
      {line&&!muted&&<button disabled={recording} onClick={()=>speaking?stop():say(line.text)}><Volume2/>{speaking?"Stop speaking":"Hear "+name}</button>}
      <button disabled={busy||recording} onClick={room.details}><ListChecks/>Task details</button>
    </>}>
    {room.composer}
  </VoiceRoom>
  return (
    <section className="worker-guide" aria-label="Your companion">
      <Companion
        profession={profile?.profession ?? "Other field work"}
        name={name}
        mouth={mouth}
        expression={
          speaking ? "speaking" : recording ? "listening" : busy ? "thinking" : "rest"
        }
      />
      <div>
        <small>
          Hi, I’m {name}{profile?.profession && ' / ' + profile.profession}
          {task ? "  /  " + task.code : ""}
        </small>
        <h2>
          {!task
            ? "Waiting for an assignment"
            : report
              ? task.state === "Reviewed"
                ? "Review complete"
                : task.state === "Expert Review"
                  ? "Submitted"
                  : "Check your report"
              : step?.title || task.title}
        </h2>
        <p aria-live="polite">{hint}</p>
        {!report &&
          !issue &&
          !recording &&
          profile?.guidance !== "Keep it brief" &&
          instruction &&
          hint !== instruction && <p>{instruction}</p>}
        {voiceNote && <p role="status">{voiceNote}</p>}
        {pack && (
          <progress
            aria-label="Steps complete"
            max={pack.steps.length}
            value={done}
          />
        )}
        <div className="worker-guide-actions">
          <button
            type="button"
            disabled={recording || busy}
            onClick={() => {
              stop();
              const next = name === "Mira" ? "Arin" : "Mira";
              if (onCharacter) onCharacter(next);
              else choose(next);
            }}
          >
            Switch to {name === "Mira" ? "Arin" : "Mira"}
          </button>
          {line && !muted && (
            <button
              type="button"
              disabled={recording}
              onClick={() => (speaking ? stop() : say(line.text))}
            >
              {speaking ? "Stop speaking" : "Hear " + name}
            </button>
          )}
          <button type="button" aria-pressed={!muted} onClick={toggleMute}>
            {muted ? "Turn voice on" : "Mute voice"}
          </button>
        </div>
      </div>
    </section>
  );
}

export function ReportSummary({
  task,
  pack,
}: {
  task: LiveTask;
  pack: LivePack;
}) {
  return (
    <section className="rb-book">
      <ReportBanner label={task.synthetic?"Practice · "+task.code:task.code}
        title={task.state==="Reviewed"?"Reviewed report":task.state==="Expert Review"?"Submitted report":"Report preview"}
        count={pack.fields.filter(f=>task.fields[f.id]?.state==="confirmed").length} total={pack.fields.length}
        files={task.evidence.filter(e=>!e.supersededBy).length}/>
      {task.validation.filter(v=>v.result==="warn"||v.result==="fail").map(v=><p key={v.ruleId} className="rb-warning">{v.reason}</p>)}
      {task.conflicts.filter(c=>!c.resolved).map(c=><p className="rb-warning" key={c.id}>Conflicting readings · {pack.fields.find(f=>f.id===c.fieldId)?.label||c.fieldId}</p>)}
      <h3>Recorded observations</h3>
        {pack.fields.map((field) => {
          const entry = task.fields[field.id];
          const sources =
            entry?.derivedFrom ?? (entry?.evidenceId ? [entry.evidenceId] : []);
          return (
            <div className="rb-row" key={field.id}>
              <small>{field.label}</small>
              <strong>
                {entry?.value != null
                  ? (typeof entry.value === "boolean"
                      ? entry.value
                        ? "Yes"
                        : "No"
                      : entry.value) +
                    " " +
                    (entry.unit ?? "")
                  : "Needs confirmation"}
              </strong>
              {entry?.state!=="confirmed"&&entry?.value!=null&&<small>Needs confirmation</small>}
              <div className="rb-links">
                {sources.map((id) => {
                  const source = task.evidence.find((e) => e.id === id);
                  return source && !source.supersededBy ? (
                    <a className="rb-chip" key={id} href={"#proof-" + id}>
                      {source.label} · {id.slice(-6)}
                    </a>
                  ) : (
                    <span key={id}>Source unavailable</span>
                  );
                })}
              </div>
            </div>
          );
        })}
    </section>
  );
}
