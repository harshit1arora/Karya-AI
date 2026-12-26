"use client";
import { useEffect, useRef, useState } from "react";
import { useContext } from "react";
import { WorkProfile } from "./WorkerGuide";
import { stage, turn, type Cursor } from "@/lib/task-talk";
import {ReportBook} from "./ReportBook";
import {VoiceRoom,RoomInput} from "./VoiceRoom";
import {MessageCircle,FileText,Paperclip} from "lucide-react";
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
import {useSessionVoice} from "./CompanionSwitch";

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

  const [panel,show]=useState<"report"|"chat"|"evidence"|null>(null);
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
    mounted = useRef(false),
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
    mounted.current=true;
    function hide() {
      if (document.hidden) {
        off();
        stop();
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      mounted.current=false;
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
  }, [lines,panel]);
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
          tell("Audio unavailable. You can keep typing.");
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
      if (!mounted.current || document.hidden) {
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
  const choices=<>{options.map(x=><button key={x} disabled={busy||working||(x!=="Cancel"&&done&&(!online||!!issue))} onClick={()=>void send(x)}>{x==="Submit report"?"Submit for review":x}</button>)}</>;
  const panelTitle=panel==="report"?"Report":panel==="chat"?"Conversation":panel==="evidence"?"Evidence":undefined;
  return <VoiceRoom name={name} profession={profile?.profession} mouth={mouth}
    title={(p.synthetic?"Practice / ":"")+p.title} step={closed?t.state:done?"Review report":step.title}
    progress={p.steps.filter(s=>t.stepStatus[s.id]==="completed").length} total={p.steps.length}
    speaking={speaking} listening={live} busy={busy||working} locked={busy||working}
    muted={muted} toggleMute={()=>mute(!muted)} back={back} backHref={studio?"/app":undefined} backLabel={studio?"Dashboard":"Task packs"}
    onSwitch={next=>{
        stop();
        setName(next);studio?.changeCompanion(next);
        move(old=>({...old,pending:false}));
        if(c.pending)set({text:"Submission paused. Review the report before sending."});
      }}
    settings={<>
      {studio&&organizerPacks.length>1&&<label>Assignment<select aria-label="Assignment" value={p.id} disabled={busy||working} onChange={e=>studio.selectPack(e.target.value)}>{organizerPacks.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>}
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

      {studio&&<button disabled={busy||working} onClick={back}>{studio.alternate}</button>}
      <a href="/app/profile">Profile and preferences</a>
    </>}
    caption={issue||reply.text||prompt}
    notice={<div className="room-notices">{notice&&notice!==reply.text&&<p>{notice}</p>}{!online&&!busy&&!closed&&!notice&&<p>Draft only. Refresh to reconnect before submitting.</p>}{error&&!(muted&&error.startsWith("Audio unavailable"))&&<p role="status">{error}</p>}</div>}
    panelTitle={panelTitle} closePanel={()=>show(null)}
    tools={<>
      <button aria-pressed={panel==="chat"} onClick={()=>show(panel==="chat"?null:"chat")}><MessageCircle/>Chat</button>
      <button aria-pressed={panel==="evidence"} onClick={()=>show(panel==="evidence"?null:"evidence")}><Paperclip/>Evidence {t.evidence.length||""}</button>
      <button aria-pressed={panel==="report"} onClick={()=>show(panel==="report"?null:"report")}><FileText/>Report</button>
    </>}
    panel={panel==="chat"?<>
      <div className="room-log" role="log">{lines.map((line,i)=><p key={i} data-worker={line.startsWith("You")}>{line}</p>)}<div ref={end}/></div>
      <Chats name={name} topic={p.title} lines={lines}/>
    </>:<ReportBook task={t} mode={panel==="evidence"?"evidence":"report"}
      footer={panel==="report"&&done&&!closed?<div className="rb-send">
        {(!online||notice)&&<p role="alert">{notice||"Reopen the task to refresh report status before submitting."}</p>}
        {c.pending&&<p role="status">Send this report and its evidence to the reviewer? Editing will pause until review.</p>}<div className="room-options">{choices}</div></div>:null}
      disabled={busy||working} edit={closed?undefined:id=>{show(null);void send("edit "+id)}}>
      {t.changeRequest&&!closed&&<p className="rb-warning">Reviewer request · {t.changeRequest.note}</p>}
      {closed&&panel==="report"&&<div className="rb-receipt" role="status">
        <strong>{t.state==="Reviewed"?"Report approved":"Report submitted"}</strong>
        <p>{t.state==="Reviewed"?[t.reviewer.name,t.reviewer.remarks].filter(Boolean).join(" · "):"Your reviewer can now see the report and evidence. Check your dashboard for feedback."}</p>
        <a href="/app">Back to dashboard →</a>
      </div>}
      {panel==="report"&&<>
            {check.calculations.map(x=><article key={x.id}>{x.label} · {x.value??"Pending"} {x.unit}</article>)}
            {check.alerts.map(a=><p key={a.ruleId}>For expert review · {a.reason}</p>)}
            {issue&&<p role="alert">{issue}</p>}

    </>}</ReportBook>}>
    {!closed&&<>
    <div className="room-options">
      {t.changeRequest&&!done&&panel!=="report"&&<button disabled={busy||working} onClick={()=>show("report")}>Review requested changes</button>}
      {(!done||panel!=="report")&&choices}
    </div>
    <RoomInput value={text} onText={write} send={()=>void send(text)} disabled={busy||working}
      listening={live} toggle={toggle} micDisabled={busy||(!live&&working)} micLabel={live?"Mic off":"Talk"} sendLabel="Send"
      placeholder={working?"Working...":live?"Speak or type":slot?"Attach your evidence":"Type or speak"}
      file={slot?{label:"Attach evidence",accept:slot.type==="audio"?"audio/*":"image/*",upload:file=>{stop();attaching.current=true;void upload(slot,file)}}:undefined}/>
    </>}
  </VoiceRoom>
}
