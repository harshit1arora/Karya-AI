import { durations, durationText, conflictBetween } from "./duration";
import type { Task } from "./types";

export type Region = { x: number; y: number; w: number; h: number };
export type Mark = Region & {
  kind: "temperature" | "duration" | "pulse" | "manual";
  value: string;
};
export type PhotoReview = { marks: Mark[]; checked: boolean; sourceId: string };

export function readings(text: string) {
  const found: Pick<Mark, "kind" | "value">[] = [];
  const normalized = text
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406))
    .replace(/(\d),(\d)/g, "$1.$2");
  for (const match of normalized.matchAll(
    /(?<![\d.+-])(\d{2,3}(?:\.\d+)?)\s*(?:°\s*|degrees?\s*)?(celsius|fahrenheit|c|f|bpm)\b/gi,
  )) {
    const unit = match[2].toUpperCase();
    found.push(
      unit === "BPM"
        ? { kind: "pulse", value: Number(match[1]) + " bpm" }
        : { kind: "temperature", value: Number(match[1]) + " °" + unit[0] },
    );
  }
  const timing = durations(normalized);
  if (
    !timing.ambiguous &&
    timing.parts.length === 1 &&
    !/\b(age|old|every|dose|next)\b/i.test(text)
  )
    found.push({
      kind: "duration",
      value: durationText(timing.parts[0], "en"),
    });
  return found;
}

// Only retain supported readings, never the full OCR text or document identifiers.
export function locate(lines: (Region & { text: string })[]) {
  return lines
    .flatMap(({ text, x, y, w, h }) =>
      readings(text).map((r) => ({ ...r, x, y, w, h })),
    )
    .slice(0, 10);
}
export function comparePhoto(marks: Mark[], notes: string[]) {
  const all = notes.flatMap(readings);
  for (const mark of marks) {
    if (mark.kind === "manual") continue;
    for (const other of [...all, ...marks]) {
      if (other.kind !== mark.kind || other.value === mark.value) continue;
      if (mark.kind === "duration" && !conflictBetween(mark.value, other.value))
        continue;
      if (mark.kind === "temperature") {
        const c = (v: string) =>
          v.endsWith("F") ? ((parseFloat(v) - 32) * 5) / 9 : parseFloat(v);
        if (Math.abs(c(mark.value) - c(other.value)) < 0.055) continue;
      }
      return (
        "Check " +
        mark.value +
        " against " +
        other.value +
        ". Verify the source and correct the note or replace the photo."
      );
    }
  }
  return null;
}
export function photoIssue(task: Task) {
  const photos = task.evidence.filter(
    (e) => e.type === "photo" && !e.supersededBy && e.photoReview,
  );
  const marks: Mark[] = [];
  for (const photo of photos) {
    const review = photo.photoReview!;
    if (
      !review.checked ||
      !task.evidence.some(
        (e) =>
          e.id === review.sourceId &&
          e.stepId === photo.stepId &&
          !e.supersededBy &&
          (e.type === "audio" || e.type === "note") &&
          Object.values(task.fields).some((f) => f.evidenceId === e.id),
      )
    )
      return "Check the photo linked to " + photo.label + ".";
    for (const mark of review.marks) {
      if (
        mark.kind !== "manual" &&
        !readings(mark.value).some(
          (v) => v.kind === mark.kind && v.value === mark.value,
        )
      )
        return "Recheck the highlighted value on " + photo.label + ".";
    }
    marks.push(...review.marks);
  }
  return comparePhoto(
    marks,
    ["entry0", "entry1", "entry2"].map((id) =>
      String(task.fields[id]?.value ?? ""),
    ),
  );
}
