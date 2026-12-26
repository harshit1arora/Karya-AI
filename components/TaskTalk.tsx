"use client";
import { useEffect, useRef, useState } from "react";
import { useContext } from "react";
import { WorkProfile } from "./WorkerGuide";
import { stage, turn, type Cursor } from "@/lib/task-talk";
import {ThemeSwitch} from "./ThemeSwitch";
import Link from "next/link";
import "./doctor.css";
import "./task-studio.css";
export type StudioOptions={selectPack:(id:string)=>void;changeCompanion:(name:"Mira"|"Arin")=>void;alternate:string;voice?:string};
import { inspect, organizerIssue, organizerPacks, slots, type Pack } from "@/lib/organizer";
import { type Task } from "@/lib/types";
import { openVoice, command } from "@/lib/liveVoice";
import { useAppStore } from "@/store/useAppStore";
import {
  recognize,
  voiceReply,
  mouthTrack,
  understandCompanion,
  consentText,
} from "@/lib/voice/companion";
import { speechShapes, playbackShape } from "@/lib/articulation";
import {CompanionSwitch,useSessionVoice} from "./CompanionSwitch";
import { Companion } from "./Companion";
import { Chats } from "./Chats";

export function TaskTalk({
  reviewIssue,studio,online,name:initialName,
  p,
  t,
  busy,
  notice,
  remember,
  submit,
  upload,
  back,
}: {
  reviewIssue?:string|null;
  studio?:StudioOptions;online:boolean;name: string;
  p: Pack;
  t: Task;
  busy: boolean;
  notice: string;
  remember: (task: Task) => Promise<void>;
  submit: () => Promise<void>;
  upload: (slot: ReturnType<typeof slots>[number], file: File) => Promise<void>;
  back: () => void;
}) {
  const profile=useContext(WorkProfile);
  const ready = useAppStore((s) => s.liveApi);
  const [name,setName]=useState(initialName);
  const [cloud, setCloud] = useSessionVoice(ready);
  const thinking = useRef<AbortController | null>(null);
  const [c, move] = useState<Cursor>({ index: 0 }),
    [text, write] = useState(""),
    [lines, log] = useState<string[]>([]),
    [muted, mute] = useState(false),
    [live, on] = useState(false),
    [working, wait] = useState(false),
    [speaking, talk] = useState(false),
    [error, tell] = useState(""),
    [reply, set] = useState({ text: "" });
  const { step, done, closed, field, slot, prompt } = stage(p, t, c);
  const dark=useAppStore(s=>s.theme==="dark");
  const [panel,show]=useState<"report"|"chat"|null>(null);
  const check=inspect(p,t);
  const issue=done&&!closed?(reviewIssue || organizerIssue(p,t)):"";
  useEffect(()=>{show(done||closed?"report":null)},[done,closed]);
  const mouth = useRef<import("@/lib/portrait").Articulation>({
      open: 0,
      round: 0,
    }),
    mic = useRef<Awaited<ReturnType<typeof openVoice>> | null>(null),
    audio = useRef<HTMLAudioElement | null>(null),
    request = useRef<AbortController | null>(null),
    speech = useRef<AbortController | null>(null),
    handler = useRef<(v: string) => void>(() => {}),
    started = useRef(false),
    end = useRef<HTMLDivElement>(null);
  function answer(s: string) {
    log((old) => [...old, name + " · " + s]);
    set({ text: s });
  }
  function stop() {
    speech.current?.abort();
    audio.current?.pause();
    audio.current = null;
    mouth.current = { open: 0, round: 0 };
    talk(false);
  }
  function off() {
    mic.current?.close();
    mic.current = null;
    request.current?.abort();
    thinking.current?.abort();
    on(false);
    wait(false);
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) {
        off();
        stop();
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      off();
      stop();
    };
  }, []);
  useEffect(() => {
    if (!busy && !started.current) {
      started.current = true;
      const next = {
        index: step.fields.findIndex(
          (f) =>
            !t.fields[f.id] ||
            slots(f).some((x) => !t.evidence.some((e) => e.id === x.id)),
        ),
      };
      if (next.index < 0) next.index = step.fields.length;
      move(next);
      answer(
        (t.changeRequest && !closed
          ? "Reviewer request. " + t.changeRequest.note + ". "
          : "") + stage(p, t, next).prompt,
      );
    }
  }, [busy]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [lines]);
  useEffect(() => {
    if (muted || !reply.text) return;
    const controller = new AbortController();
    speech.current = controller;
    async function play() {
      try {
        for (const part of reply.text.match(
          /[\s\S]{1,300}(?:\s|$)|[\s\S]{1,300}/g,
        ) || []) {
          let cues: number[][], a: HTMLAudioElement;
          if (cloud) {
            const url = await voiceReply(
              part,
              /[\u0900-\u097F]/.test(part) ? "hi" : "en",
              name,
              studio?.voice || "Zira",
              controller.signal,
            );
            cues = await mouthTrack(url);
            if (controller.signal.aborted) return;
            a = new Audio(url);
          } else {
            const res = await fetch("/local-speech", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                text: part,
                lang: "en",
                speaker: name === "Arin" ? "David" : "Zira",
              }),
              signal: controller.signal,
            });
            if (!res.ok) throw Error();
            const data = await res.json();
            if (controller.signal.aborted) return;
            cues = speechShapes(data.audio, data.cues);
            a = new Audio("data:audio/wav;base64," + data.audio);
          }
          audio.current = a;
          await new Promise<void>((resolve, reject) => {
            a.onended = () => resolve();
            a.onerror = () => reject();
            a.onpause = () => resolve();
            a.play()
              .then(() => {
                if (controller.signal.aborted) return;
                talk(true);
                function tick() {
                  if (audio.current !== a || a.paused) return;
                  mouth.current = {
                    ...playbackShape(cues, a.currentTime),
                    at: a.currentTime,
                    duration: a.duration,
                  };
                  requestAnimationFrame(tick);
                }
                tick();
              })
              .catch(reject);
          });
          if (controller.signal.aborted) return;
        }
      } catch {
        if (!controller.signal.aborted)
          tell("Playback unavailable. Follow the messages below.");
      } finally {
        if (!controller.signal.aborted) stop();
      }
    }
    void play();
    return stop;
  }, [reply, muted, cloud]);
  useEffect(() => {
    mic.current?.update(speaking, !working && !busy && !closed);
    if (closed) off();
  }, [speaking, busy, working, live, closed]);
  async function send(v: string) {
    if (!v.trim() || busy || closed) return;
    stop();
    tell("");
    write("");
    log((old) => [...old, "You · " + v]);
    if (/^(?:(?:show|review|read)(?: my| the)? report|report|रिपोर्ट दिखाओ)[.!?]?$/i.test(v.trim())) {
      move({...c,pending:false});
      show("report");
      answer(prompt);
      return;
    }
    let input = v;
    const local = turn(p, t, c, v);
    // Keep every control command local. Only an active answer can be interpreted.
    if (
      cloud &&
      field &&
      !slot &&
      !done &&
      !/^(?:edit |change |correct |skip$|next$|continue$|submit\b|confirm\b|cancel$|आगे|छोड़ो)/i.test(
        v.trim(),
      ) &&
      !field.choices?.includes(v.trim())
    ) {
      const ctrl = new AbortController();
      thinking.current = ctrl;
      wait(true);
      try {
        const ai = await understandCompanion(
          name,
          v,
          p.id,
          p.config.steps.indexOf(step),
          c.index,
          prompt,
          ctrl.signal,
        );
        if (ctrl.signal.aborted) return;
        if (ai.kind === "reply") {
          answer(ai.message);
          return;
        }
        // Never dispatch model-generated text as a control command.
        if (field.type === "number" && /^[+-]?\d+(?:\.\d+)?$/.test(ai.value))
          input = ai.value;
        if (field.type === "choice" && field.choices?.includes(ai.value)) {
          if (
            /^(?:edit |change |correct |skip$|next$|submit|cancel|confirm)/i.test(
              ai.value,
            )
          ) {
            answer(prompt);
            return;
          }
          input = ai.value;
        }
      } catch {
        if (!ctrl.signal.aborted)
          tell(
            "Sarvam couldn't check this answer. Nothing changed. Retry or switch to local mode.",
          );
        return;
      } finally {
        if (thinking.current === ctrl) {
          thinking.current = null;
          wait(false);
        }
      }
    }
    const result = input === v ? local : turn(p, t, c, input);
    move(result.cursor);
    if (issue && result.cursor.pending) {
      move({...c,pending:false});
      answer(issue);
      return;
    }
    if (result.submit) {
      if(issue||!online){answer(issue||"Refresh to reconnect before submitting.");return}
      await submit();
      return;
    }
    if (result.task !== t) void remember(result.task);
    answer(
      [result.message, stage(p, result.task, result.cursor).prompt]
        .filter(Boolean)
        .join(" "),
    );
  }
  useEffect(() => {
    handler.current = (v) => void send(v);
  });
  useEffect(() => {
    if (closed && started.current && lines.length) answer(prompt);
  }, [closed]);
  useEffect(() => {
    if (notice && started.current) answer(notice);
  }, [notice]);
  async function toggle() {
    if (mic.current) {
      off();
      return;
    }
    wait(true);
    tell("");
    stop();
    try {
      const connection = await openVoice(
        stop,
        async (blob) => {
          if (!mic.current || request.current) return;
          wait(true);
          const ctrl = new AbortController();
          request.current = ctrl;
          const timer = setTimeout(() => ctrl.abort(), 25000);
          try {
            const r = await recognize(blob, "auto", "en", cloud, ctrl.signal);
            ctrl.signal.throwIfAborted();
            if (command(r.text) === "end") off();
            else if (r.text.trim()) handler.current(r.text);
            else tell("I missed that. Try again or type.");
          } catch {
            if (mic.current)
              tell("Speech unavailable. Please type your answer.");
          } finally {
            clearTimeout(timer);
            request.current = null;
            if (!thinking.current) wait(false);
          }
        },
        off,
      );
      if (!end.current || document.hidden) {
        connection.close();
        return;
      }
      mic.current = connection;
      on(true);
      mute(false);
    } catch {
      tell("Allow microphone access or type your answer.");
    } finally {
      wait(false);
    }
  }
  const attaching = useRef(false);
  useEffect(() => {
    if (!attaching.current || busy) return;
    attaching.current = false;
    if (!notice && field && !closed && !done) {
      const next = slot ? c : { index: c.index + 1 };
      move(next);
      void remember(t);
      log((old) => [...old, "You · Attached evidence for " + field.label]);
      answer(stage(p, t, next).prompt);
    }
  }, [t, busy]);
  const options = done
    ? c.pending
      ? ["Confirm submission", "Cancel"]
      : ["Submit report"]
    : !field
      ? ["Next"]
      : slot
        ? []
        : [...(field.choices || []), ...(field.required ? [] : ["Skip"])];
  return (
    <section className={"studio checklistStudio"+(dark?" night":"")}>
      <div className="checkBackdrop"><div className="sky"/><div className="ridge"/><div className="ridge near"/></div>
      <div className="orgActions">
        {studio&&<Link href="/app">Home</Link>}
        <button disabled={busy||working} onClick={back}>
          {studio?.alternate||"← Task packs"}
        </button>
        <button onClick={() => mute(!muted)}>
          {muted ? "Enable voice" : "Mute voice"}
        </button>
        {ready && !closed && (
          <button
            disabled={working || busy || live}
            aria-pressed={cloud}
            onClick={() => {
              if (!cloud && !window.confirm(consentText)) return;
              stop();
              setCloud(!cloud);
              tell("");
            }}
          >
            {cloud ? "Sarvam on" : "Use Sarvam"}
          </button>
        )}
        <ThemeSwitch/>
        <Chats name={name} topic={p.title} lines={lines} />
      </div>
      <CompanionSwitch profession={profile?.profession} active={name} disabled={busy||working} onChange={next=>{
        stop();
        setName(next);studio?.changeCompanion(next);
        move(old=>({...old,pending:false}));
        if(c.pending)set({text:"Submission paused. Review the report before sending."});
      }}/>
      <div className="checkTitle">
        <div><small>{p.synthetic?"Practice · ":""}{studio&&organizerPacks.length>1?<select aria-label="Assignment" value={p.id} disabled={busy||working} onChange={e=>studio.selectPack(e.target.value)}>{organizerPacks.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select>:p.title}</small>
        <h2>{closed?t.state:done?"Review report":step.title}</h2></div>
        <button aria-pressed={panel==="chat"} onClick={()=>show(panel==="chat"?null:"chat")}>Chat</button>
        <button aria-pressed={panel==="report"} onClick={()=>show(panel==="report"?null:"report")}>Report</button>
      </div>
      <div className="checkStage">
        <div className="actor">
        <Companion
          profession={profile?.profession ?? "Other field work"}
          name={name}
          mouth={mouth}
          expression={
            speaking
              ? "speaking"
              : working
                ? "thinking"
                : live
                  ? "listening"
                  : "rest"
          }
        />
        </div>
        <div className="checkSheet" hidden={!panel}>
          <button className="dismiss" aria-label="Close panel" onClick={()=>show(null)}>×</button>
          <div hidden={panel!=="chat"}>
          <strong>Conversation</strong>
      <div role="log" className="talkLog">
        {lines.map((line, i) => (
          <p key={i} data-worker={line.startsWith("You ·")}>
            {line}
          </p>
        ))}
        <div ref={end} />
      </div>
          </div>
          <div hidden={panel!=="report"}>
            <strong>Recorded answers and evidence</strong>
            {!Object.keys(t.fields).length&&<p>Your answers will appear here.</p>}
            {t.changeRequest&&!closed&&<p>Reviewer request · {t.changeRequest.note}</p>}
            {t.state==="Reviewed" && <p>{t.reviewer.name} · {t.reviewer.remarks}</p>}
        {p.config.steps
          .flatMap((s) => s.fields)
          .map(
            (f) =>
              t.fields[f.id] && (
                <article key={f.id}>
                  {f.label} · {String(t.fields[f.id].value)}{" "}
                  {!closed && (
                    <button
                      disabled={busy || working}
                      onClick={() => {show(null);void send("edit " + f.id)}}
                    >
                      Edit {f.label}
                    </button>
                  )}
                  {slots(f).map((x) => {
                    const e = t.evidence.find((y) => y.id === x.id);
                    return (
                      e &&
                      (x.type === "audio" ? (
                        <audio key={x.id} controls src={e.dataUrl} />
                      ) : (
                        <img key={x.id} alt={x.label} src={e.dataUrl} />
                      ))
                    );
                  })}
                </article>
              ),
          )}
            {check.calculations.map(x=><article key={x.id}>{x.label} · {x.value??"Pending"} {x.unit}</article>)}
            {check.alerts.map(a=><p key={a.ruleId}>For expert review · {a.reason}</p>)}
            {issue&&<p role="alert">{issue}</p>}
          </div>
        </div>
      </div>
      <div className="checkDock">
        {t.changeRequest && !closed && !done && panel!=="report" && <button disabled={busy || working}
          onClick={()=>show("report")}>Review requested changes</button>}
        <div className="checkCaption" role="status">{issue || reply.text || prompt}</div>
        {notice&&notice!==reply.text&&<p>{notice}</p>}
        {!online&&!busy&&!closed&&<p>Draft only · Refresh to reconnect before submitting.</p>}
      {error && <p role="status">{error}</p>}
      {!closed && (
        <>
          {slot && (
            <label className="orgFile">
              {slot.label}
              <input
                aria-label="Attach evidence"
                type="file"
                disabled={busy || working}
                accept={slot.type === "audio" ? "audio/*" : "image/*"}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  stop();
                  attaching.current = true;
                  await upload(slot, file);
                }}
              />
            </label>
          )}
          <div className="orgActions">
            {options.map((x) => (
              <button
                key={x}
                disabled={busy || working || (x!=="Cancel"&&done&&(!online||!!issue))}
                onClick={() => void send(x)}
              >
                {x}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <button
              type="button"
              onClick={toggle}
              disabled={busy || (!live && working)}
            >
              {live ? "Mic off" : "Talk"}
            </button>
            <input
              maxLength={1500}
              disabled={busy || working}
              type="text" aria-label="Task message"
              placeholder={
                working
                  ? "Listening…"
                  : live
                    ? "Mic on · speak or type"
                    : "Type your answer"
              }
              value={text}
              onChange={(e) => write(e.target.value)}
            />
            <button
              className="primaryPack"
              disabled={busy || working || !text.trim()}
            >
              Send
            </button>
          </form>
        </>
      )}
      </div>
    </section>
  );
}
