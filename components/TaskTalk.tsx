"use client";
import { useEffect, useRef, useState } from "react";
import { stage, turn, type Cursor } from "@/lib/task-talk";
import { slots, type Pack } from "@/lib/organizer";
import { type Task } from "@/lib/types";
import { openVoice, command } from "@/lib/liveVoice";
import { recognize } from "@/lib/voice/companion";
import { speechShapes, playbackShape } from "@/lib/articulation";
import { Companion } from "./Companion";
import { Chats } from "./Chats";

export function TaskTalk({
  name,
  p,
  t,
  busy,
  notice,
  remember,
  submit,
  upload,
  back,
}: {
  name: string;
  p: Pack;
  t: Task;
  busy: boolean;
  notice: string;
  remember: (task: Task) => Promise<void>;
  submit: () => Promise<void>;
  upload: (slot: ReturnType<typeof slots>[number], file: File) => Promise<void>;
  back: () => void;
}) {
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
          const cues = speechShapes(data.audio, data.cues),
            a = new Audio("data:audio/wav;base64," + data.audio);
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
  }, [reply, muted]);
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
    const result = turn(p, t, c, v);
    move(result.cursor);
    if (result.submit) {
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
            const r = await recognize(blob, "auto", "en", false, ctrl.signal);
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
            wait(false);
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
    <section className="taskTalk">
      <div className="orgActions">
        <button disabled={busy} onClick={back}>
          ← Task packs
        </button>
        <button onClick={() => mute(!muted)}>
          {muted ? "Enable voice" : "Mute voice"}
        </button>
        <Chats name={name} topic={p.title} lines={lines} />
      </div>
      <div className="talkIdentity">
        <Companion
          name={name}
          mouth={mouth}
          expression={speaking ? "speaking" : live ? "listening" : "rest"}
        />
        <div>
          <small>
            {p.synthetic ? "PRACTICE · " : ""}
            {p.title}
          </small>
          <h2>
            {name} · {closed ? t.state : done ? "Review report" : step.title}
          </h2>
        </div>
      </div>
      <div role="log" className="talkLog">
        {lines.map((line, i) => (
          <p key={i} data-worker={line.startsWith("You ·")}>
            {line}
          </p>
        ))}
        <div ref={end} />
      </div>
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
                disabled={busy || working}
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
              aria-label="Task message"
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
      <details>
        <summary>Recorded answers and evidence</summary>
        {p.config.steps
          .flatMap((s) => s.fields)
          .map(
            (f) =>
              t.fields[f.id] && (
                <article key={f.id}>
                  {f.label} · {String(t.fields[f.id].value)}{" "}
                  {!closed && (
                    <button
                      disabled={busy}
                      onClick={() => void send("edit " + f.id)}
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
      </details>
    </section>
  );
}
