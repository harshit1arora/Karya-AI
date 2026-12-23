import {
  advance,
  inspect,
  organizerIssue,
  recordField,
  slots,
  type Pack,
} from "./organizer";
import type { Task } from "./types";
import { command } from "./liveVoice";
import { questionOrNegatedControl } from "./voice/phrases";
export type Cursor = { index: number; pending?: boolean };
export function stage(p: Pack, t: Task, c: Cursor) {
  const step = p.config.steps.find((s) => s.id === t.currentStepId)!;
  const done = p.steps.every((s) => t.stepStatus[s.id] === "completed");
  const closed = ["Expert Review", "Reviewed"].includes(t.state);
  const field = step.fields[c.index];
  const slot =
    field &&
    t.fields[field.id] &&
    slots(field).find((x) => !t.evidence.some((e) => e.id === x.id));
  const check = inspect(p, t);
  const summary = (all: boolean) =>
    (all ? p.config.steps : [step])
      .flatMap((s) =>
        s.fields.map((f) =>
          t.fields[f.id]
            ? f.label + " " + t.fields[f.id].value + " " + (f.unit || "")
            : "",
        ),
      )
      .filter(Boolean)
      .join(". ");
  const prompt = closed
    ? t.state === "Reviewed"
      ? "Reviewed."
      : "Submitted for expert review."
    : done
      ? c.pending
        ? "Say confirm submission to send this report, or cancel."
        : [
            summary(true),
            ...check.calculations.map(
              (x) => x.label + " " + x.value + " " + (x.unit || ""),
            ),
            ...check.alerts.map((x) => x.reason),
            organizerIssue(p, t) ||
              "Say submit report or edit followed by the field name.",
          ]
            .filter(Boolean)
            .join(". ")
      : !field
        ? summary(false) +
          ". Say next to confirm this step, or edit followed by the field name."
        : slot
          ? "Attach " + slot.label + " before continuing."
          : (c.index === 0 ? step.instruction + " " : "") +
            field.label +
            "? " +
            (field.choices?.join(", ") || "") +
            (field.required ? "" : " Say skip to leave blank.");
  return { step, done, closed, field, slot, prompt };
}
export function turn(
  p: Pack,
  t: Task,
  c: Cursor,
  raw: string,
): { task: Task; cursor: Cursor; message?: string; submit?: boolean } {
  const { step, done, closed, field, slot } = stage(p, t, c);
  const value = raw
      .trim()
      .replace(/[।!?]$/, "")
      .replace(/\.$/, ""),
    a = value.toLowerCase();
  const stay = (message?: string) => ({
    task: t,
    cursor: { index: c.index },
    message,
  });
  if (closed || !value) return stay();
  if (questionOrNegatedControl(raw) && (done || !field || field.type !== "text")) return stay("Please state the answer or command directly.");
  const edit = a.match(/^(?:change|edit|correct) (.+)$/);
  if (edit) {
    const matches = p.config.steps
      .flatMap((s, j) => s.fields.map((f, index) => ({ s, j, f, index })))
      .filter(({ f }) => [f.id, f.label.toLowerCase()].includes(edit[1]));
    const m = matches[0];
    if (
      matches.length !== 1 ||
      m.j > p.config.steps.indexOf(step) ||
      (!done && m.s === step && m.index > c.index)
    )
      return stay("Use the ID of a current or earlier field.");
    const task = recordField(t, m.f, m.s.id, "");
    task.evidence = task.evidence.filter(
      (e) => !slots(m.f).some((x) => x.id === e.id),
    );
    return {
      task: {
        ...task,
        currentStepId: m.s.id,
        stepStatus: { ...task.stepStatus, [m.s.id]: "in-progress" },
      },
      cursor: { index: m.index },
    };
  }
  if (done) {
    const issue = organizerIssue(p, t);
    if (issue) return stay(issue);
    if (c.pending && /^(confirm submission|confirm submit|सबमिट पक्का)$/.test(a))
      return { ...stay(), submit: true };
    if (/^(submit( report| for review)?|summet report|summit report|send for review|सबमिट करो)$/.test(a))
      return { task: t, cursor: { index: c.index, pending: true } };
    return stay();
  }
  if (
    /^(repeat|help|review|submit|submit report|confirm submission|cancel|दोहराओ)$/.test(
      a,
    )
  )
    return stay();
  if (!field) {
    if (!/^(next|continue|आगे|अगला)$/.test(a) && command(a) !== "confirm")
      return stay();
    try {
      return { task: advance(p, t), cursor: { index: 0 } };
    } catch (e) {
      return stay((e as Error).message);
    }
  }
  if (slot) return stay("This evidence is required.");
  const next = { index: c.index + 1 };
  if (/^(skip|छोड़ो)$/.test(a)) {
    if (field.required) return stay("This field is required.");
    const task = recordField(t, field, step.id, "");
    task.evidence = task.evidence.filter(
      (e) => !slots(field).some((x) => x.id === e.id),
    );
    return { task, cursor: next };
  }
  if (/^(next|continue|आगे)$/.test(a))
    return t.fields[field.id]
      ? { task: t, cursor: next }
      : stay("Give the value first.");
  let answer = raw.trim();
  if (field.type === "choice")
    answer = field.choices!.find((x) => x.toLowerCase() === a) || "";
  if (field.type === "number") {
    const words =
      "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
        " ",
      );
    const index = words.indexOf(a);
    answer =
      index >= 0
        ? String(index)
        : value.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406));
  }
  if (!answer) return stay("Choose one of the listed options.");
  const task = recordField(t, field, step.id, answer);
  const issue = inspect(p, task).failures.find((x) => x.ruleId === field.id);
  if (issue) return stay(issue.reason);
  return {
    task,
    cursor: slots(field).some((x) => !task.evidence.some((e) => e.id === x.id))
      ? c
      : next,
  };
}
