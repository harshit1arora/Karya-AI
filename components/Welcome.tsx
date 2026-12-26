"use client";
import { KitPreview } from "./Companion";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { useRef, useState } from "react";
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
    [busy, wait] = useState(false),
    [error, alert] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const q = questions[index],
    selected = q && answers[q.key],
    last = index === questions.length - 1;
  function go(n: number) {
    audio.current?.pause();
    alert("");
    set(n);
  }
  function preview(v: string) {
    audio.current?.pause();
    const player = (audio.current = new Audio("/studio/indian-" + v + ".wav"));
    player.play().catch(() => alert("Preview unavailable on this browser."));
  }
  const panel = index === -1;
  return (
    <div className="welcomeStudio">
      <section className="welcomeBody">
        <header>
          <span>
            <img src="/icon.svg" width="30" height="30" alt="" /> Kaarya AI
          </span>
          <div className="setup-tools">{editing ? <a href="/app">Close</a> : <small>Personal setup</small>}<ThemeSwitch/></div>
        </header>
        <main key={index}>
          {panel ? (
            <>
              <small>YOUR SPACE</small>
              <h1>My profile</h1>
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
              {questions.map((item, j) => (
                <button
                  type="button"
                  className="profileRow"
                  onClick={() => go(j)}
                  key={item.key}
                >
                  {labels[j]}
                  <strong>{answers[item.key] || "Choose"}</strong>
                  <ChevronRight size={16} />
                </button>
              ))}
              <details>
                <summary>Language & input preferences</summary>
                {(["language", "input"] as const).map((k) => (
                  <label key={k}>
                    {k === "language" ? "Speech language" : "Preferred input"}
                    <select
                      value={
                        answers[k] ??
                        (k === "language" ? "English" : "Speak a note")
                      }
                      onChange={(e) =>
                        choose({ ...answers, [k]: e.target.value })
                      }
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
                <p>Offline Doctor speech currently supports English.</p>
              </details>
            </>
          ) : (
            <>
              <div className="wizardProgress">
                {questions.map((a, j) => (
                  <i key={a.key} className={j <= index ? "active" : ""} />
                ))}
              </div>
              <small>
                {editing ? "EDIT PROFILE" : "STEP " + (index + 1) + " OF 5"}
              </small>
              <h1>{q.title}</h1>
              <p>{q.hint}</p>
              {last && answers.profession === "Doctor" && (
                <p>
                  Use fictional cases only. Leave out patient details, faces and
                  identifiers. Confirmed notes and attachments are saved on this
                  device and shared on submission.
                </p>
              )}
              <div
                className={"options " + q.key}
                role="radiogroup"
                aria-label={q.title}
              >
                {q.choices.map((v, k) => {
                  const Icon = icons[k];
                  return (
                    <div className="choiceLine" key={v}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected === v}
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
            </>
          )}
          <div className="wizardButtons">
            {!panel && (editing || index > 0) && (
              <button
                type="button"
                aria-label="Back"
                onClick={() => go(editing ? -1 : index - 1)}
              >
                <ArrowLeft />
              </button>
            )}
            {panel || (!editing && last) ? (
              <button
                className="advance"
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
                {busy
                  ? "Saving…"
                  : panel
                    ? "Save changes"
                    : "Open my workspace"}
                <ArrowRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                className="advance"
                disabled={!selected}
                onClick={() => go(editing ? -1 : index + 1)}
              >
                {editing ? "Done" : "Continue"}
                <ArrowRight size={18} />
              </button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
        </main>
      </section>
      <aside aria-hidden="true">

        <div className="welcomeWords">
          {answers.character
            ? "Meet " + answers.character + "."
            : "Your work. Your voice."}
          <p>
            {answers.character
              ? "Your companion for the work ahead."
              : "A workspace built around what you do."}
          </p>
        </div>
      </aside>
    </div>
  );
}
