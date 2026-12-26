"use client";
import { AccountFrame } from "./Account";
import { KitPreview } from "./Companion";
import { SpaceHeader, SpaceAvatar } from "./Workspace";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Volume2,
  ChevronRight,
  Stethoscope,
  Wrench,
  Zap,
  HardHat,
  ScanLine,
  Headphones,
  BriefcaseBusiness,
  CalendarDays,
  Bot,
  AudioLines,
  MessagesSquare,
  Languages,
} from "lucide-react";
import { questions, type Profile } from "@/lib/professions";
import "./welcome.css";

const icons = [
  Stethoscope,
  Wrench,
  Zap,
  HardHat,
  ScanLine,
  Headphones,
  BriefcaseBusiness,
  CalendarDays,
  Bot,
  AudioLines,
  MessagesSquare,
  Languages,
];
const rowIcons = [
  BriefcaseBusiness,
  CalendarDays,
  Bot,
  AudioLines,
  MessagesSquare,
];
const labels = ["Profession", "Age group", "Companion", "Voice", "Guidance"];
const descriptions: Record<string, string> = {
  Mira: "Female companion",
  Arin: "Male companion",
  Zira: "Indian English · warm and clear",
  Mark: "Indian English · warm and steady",
  David: "Indian English · deep and measured",
  "Guide me step by step": "Explain each prompt as we go.",
  "Keep it brief": "Ask only what’s needed.",
};
export function Welcome({
  profile,
  name,
  editing,
  save,
}: {
  profile: Profile | null;
  name: string;
  editing: boolean;
  save: (data: FormData) => Promise<void>;
}) {
  const [index, set] = useState(editing ? -1 : 0),
    [answers, choose] = useState<Partial<Profile>>(profile ?? {}),
    [beforeEdit, remember] = useState<Partial<Profile>>({}),
    [busy, wait] = useState(false),
    [error, alert] = useState("");
  useEffect(() => {
    if (editing || profile || location.pathname !== "/setup") return;
    try {
      const key = "kaarya:guest-preview";
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      sessionStorage.removeItem(key);
      const { profession, character, at } = JSON.parse(raw);
      if (
        Date.now() - at < 120000 &&
        questions[0].choices.some((role) => role === profession) &&
        (character === "Mira" || character === "Arin")
      ) {
        choose({ profession, character });
      }
    } catch {
      /* Optional preview preferences. */
    }
  }, [editing, profile]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const q = questions[index],
    selected = q && answers[q.key],
    last = index === questions.length - 1;
  function go(n: number) {
    audio.current?.pause();
    audio.current = null;
    alert("");
    set(n);
    window.scrollTo(0, 0);
  }
  function preview(v: string) {
    alert("");
    audio.current?.pause();
    const player = (audio.current = new Audio("/studio/indian-" + v + ".wav"));
    player.play().catch(() => {
      if (audio.current === player)
        alert("Preview unavailable on this browser.");
    });
  }
  useEffect(() => () => audio.current?.pause(), []);
  const panel = index === -1;
  const persona = answers.character || "Mira";
  const profession = answers.profession || "Other field work";
  const controls = (
    <>
      <div className="wizardButtons">
        {!panel && (editing || index > 0) && (
          <button
            type="button"
            aria-label="Back"
            onClick={() => {
              if (editing) choose(beforeEdit);
              go(editing ? -1 : index - 1);
            }}
          >
            <ArrowLeft />
          </button>
        )}
        {panel || (!editing && last) ? (
          <button
            className="space-action"
            type="button"
            disabled={busy || !questions.every((a) => answers[a.key])}
            onClick={async () => {
              if (editing && !(answers.displayName ?? name).trim()) {
                alert("Enter a display name.");
                return;
              }
              wait(true);
              audio.current?.pause();
              const data = new FormData();
              for (const [key, value] of Object.entries(answers))
                if (value) data.set(key, value);
              data.set("displayName", answers.displayName ?? name);
              try {
                await save(data);
              } catch {
                alert("Could not save your preferences. Please retry.");
              } finally {
                wait(false);
              }
            }}
          >
            {busy ? "Saving…" : panel ? "Save changes" : "Open my workspace"}
            <ArrowRight size={18} />
          </button>
        ) : (
          <button
            type="button"
            className="space-action"
            disabled={!selected}
            onClick={() => go(editing ? -1 : index + 1)}
          >
            {editing ? "Done" : "Continue"}
            <ArrowRight size={18} />
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
  const dirty = Object.entries(answers).some(
    ([key, value]) => value !== profile?.[key as keyof Profile],
  );
  if (panel)
    return (
      <AccountFrame
        profile={answers}
        name={answers.displayName ?? name}
        dirty={dirty}
      >
        <div className="ka-title">
          <h1>My profile</h1>
          <p>Personalize your workspace and companion.</p>
        </div>
        <div className="ka-edit">
          <label>
            Display name
            <input
              value={answers.displayName ?? name}
              maxLength={80}
              onChange={(e) =>
                choose({ ...answers, displayName: e.target.value })
              }
            />
          </label>
          {questions.map((item, j) => {
            const Icon = rowIcons[j];
            return (
              <button
                type="button"
                className="profileRow"
                onClick={() => {
                  remember(answers);
                  go(j);
                }}
                key={item.key}
              >
                <Icon size={18} />
                <span>{labels[j]}</span>
                <strong>{answers[item.key] || "Choose"}</strong>
                <ChevronRight size={16} />
              </button>
            );
          })}
          <details>
            <summary>
              <Languages size={18} />
              Language & input preferences
              <ChevronRight size={16} />
            </summary>
            {(["language", "input"] as const).map((k) => (
              <label key={k}>
                {k === "language" ? "Speech language" : "Preferred input"}
                <select
                  value={
                    answers[k] ??
                    (k === "language" ? "English" : "Speak a note")
                  }
                  onChange={(e) => choose({ ...answers, [k]: e.target.value })}
                >
                  {(k === "language"
                    ? ["English", "Hindi", "Tamil", "Telugu"]
                    : ["Speak a note", "Type a note"]
                  ).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
            {answers.profession === "Doctor" && (
              <p>Offline Doctor speech currently supports English.</p>
            )}
          </details>
        </div>
        {controls}
      </AccountFrame>
    );
  return (
    <div className="space-shell">
      <SpaceHeader setup={!editing} editing={editing} />
      <section className="setup-frame">
        <div className="setup-portrait">
          <SpaceAvatar companion={persona} profession={profession} />
        </div>
        <main className="setup-card" key={index}>
          {!editing && (
            <div className="wizardProgress" aria-hidden="true">
              {questions.map((a, j) => (
                <i key={a.key} className={j <= index ? "active" : ""} />
              ))}
            </div>
          )}
          <small className="space-tag">
            {editing
              ? "EDIT PROFILE"
              : "STEP " +
                (index + 1) +
                " OF " +
                questions.length +
                " / " +
                labels[index]}
          </small>
          <h1 aria-live="polite">{q.title}</h1>
          <p>{q.hint}</p>
          {last && answers.profession === "Doctor" && (
            <p>
              Use fictional cases only. Leave out patient details, faces and
              identifiers. Confirmed notes and attachments are saved on this
              device and shared on submission.
            </p>
          )}
          <div className={"options " + q.key} role="group" aria-label={q.title}>
            {q.choices.map((v, k) => {
              const Icon = icons[k];
              return (
                <div className="choiceLine" key={v}>
                  <button
                    type="button"
                    aria-pressed={selected === v}
                    onClick={() => {
                      choose({ ...answers, [q.key]: v });
                      if (q.key === "voice") preview(v);
                    }}
                  >
                    {q.key === "profession" && <Icon size={19} />}
                    {q.key === "character" && (
                      <KitPreview name={v} profession={answers.profession} />
                    )}
                    <span>
                      {v}
                      {descriptions[v] && <em>{descriptions[v]}</em>}
                    </span>
                    {q.key === "voice" && <Volume2 size={17} />}
                    <b>{selected === v && <Check size={14} />}</b>
                  </button>
                </div>
              );
            })}
          </div>
          {controls}
        </main>
      </section>
    </div>
  );
}
