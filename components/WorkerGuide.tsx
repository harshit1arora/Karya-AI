"use client";

import { createContext, useRef, useState } from "react";
import type { Profile } from "@/lib/professions";
import type { LiveTask, LivePack } from "@/lib/live-api";
import { Companion } from "./Companion";

export const WorkProfile = createContext<Profile | null>(null);

export function WorkerGuide({
  profile,
  task,
  pack,
  recording,
  busy,
  report,
}: {
  profile: Profile | null;
  task: LiveTask | null;
  pack: LivePack | null;
  recording: boolean;
  busy: boolean;
  report: boolean;
}) {
  const [choice, choose] = useState<string>();
  const name = choice ?? (profile?.character === "Arin" ? "Arin" : "Mira");
  const mouth = useRef({ open: 0, round: 0 });
  const step = pack?.steps.find((s) => s.id === task?.currentStepId);
  const issue = task?.validation.find(
    (r) => r.result === "fail" && r.stepId === step?.id,
  );
  const done = Object.values(task?.stepStatus ?? {}).filter(
    (v) => v === "completed",
  ).length;
  const instruction =
    (profile?.language === "Hindi" && step?.instructionHi) || step?.instruction;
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
            : task.correction && !task.correction.resolved
              ? "Your reviewer requested a correction. Check the feedback below."
              : issue?.reason ||
                instruction ||
                "Check your evidence and complete this step.";
  return (
    <section className="worker-guide" aria-label="Your companion">
      <Companion
        name={name}
        mouth={mouth}
        expression={recording ? "listening" : busy ? "thinking" : "rest"}
      />
      <div>
        <small>
          Hi, I’m {name}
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
        {pack && (
          <progress
            aria-label="Steps complete"
            max={pack.steps.length}
            value={done}
          />
        )}
        <button
          type="button"
          disabled={recording || busy}
          onClick={() => choose(name === "Mira" ? "Arin" : "Mira")}
        >
          Switch to {name === "Mira" ? "Arin" : "Mira"}
        </button>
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
    <section className="card card-border bg-base-100">
      <div className="card-body">
        <h2 className="card-title">
          {task.state === "Reviewed"
            ? "Reviewed report"
            : task.state === "Expert Review"
              ? "Submitted report"
              : "Report preview"}
        </h2>
        {pack.fields.map((field) => {
          const entry = task.fields[field.id];
          const sources =
            entry?.derivedFrom ?? (entry?.evidenceId ? [entry.evidenceId] : []);
          return (
            <div className="report-row" key={field.id}>
              <strong>{field.label}</strong>
              <span>
                {entry?.state === "confirmed"
                  ? (typeof entry.value === "boolean"
                      ? entry.value
                        ? "Yes"
                        : "No"
                      : entry.value) +
                    " " +
                    (entry.unit ?? "")
                  : "Needs confirmation"}
              </span>
              <div>
                {sources.map((id) => {
                  const source = task.evidence.find((e) => e.id === id);
                  return source ? (
                    <a key={id} href={"#proof-" + id}>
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
        {task.validation
          .filter((v) => v.result === "warn")
          .map((v) => (
            <p key={v.ruleId}>{v.reason}</p>
          ))}
        <p>
          {task.evidence.length} evidence items ·{" "}
          {task.conflicts.filter((c) => !c.resolved).length} unresolved
          conflicts
        </p>
      </div>
    </section>
  );
}
