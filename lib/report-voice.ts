import { consultPack } from "./consult";
import type { Task } from "./types";

export function reportIntent(input: string) {
  const s = input
    .toLowerCase()
    .replace(/[,،]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!।]+$/, "")
    .trim();
  if (
    /^(what (?:needs fixing|should i fix|did the reviewer say|needs changing)|read (?:the )?feedback|reviewer feedback|क्या बदलना है|kya badalna hai)[?]?$/.test(
      s,
    )
  )
    return "feedback";
  if (
    /^(fix it|make changes|correct it|start correction|ठीक करो|theek karo)$/.test(
      s,
    )
  )
    return "fix";
  if (
    /^(confirm (submission|submit|resubmission)|yes submit (it|the report)|हाँ रिपोर्ट भेजो|हां रिपोर्ट भेजो|haan report bhejo|सबमिशन कन्फर्म)$/.test(
      s,
    )
  )
    return "confirm";
  if (
    /^(please )?(submit|send|resubmit|resend|re-submit|re-send)( my| the| this)?( report| handoff| it)?( for review)?$|^(रिपोर्ट|report) (फिर भेजो|दोबारा भेजो|phir bhejo|भेजो|भेज दें|सबमिट करो|bhejo|submit karo)$/.test(
      s,
    )
  )
    return "submit";
  if (
    /^(please )?(read|review|show|open|prepare|create|read back)( me)?( my| the| this)? (report|handoff|notes)( please)?$|^(रिपोर्ट|report) (सुनाओ|पढ़ो|दिखाओ|बनाओ|sunao|padho|dikhao|banao)$/.test(
      s,
    )
  )
    return "read";
  if (
    /^(cancel( submission)?|don't submit|do not submit|रद्द करो|मत भेजो|mat bhejo)$/.test(
      s,
    )
  )
    return "cancel";
  if (
    /^(continue|what.s missing|what is missing|what else|आगे|aage|क्या बाकी है)[?]?$/.test(
      s,
    )
  )
    return "continue";
  const edit =
    /^(?:edit|change|correct) (?:the |my )?(concern|timeline|observation|question|expert question)$/.exec(
      s,
    );
  if (edit)
    return Math.min(
      3,
      [
        "concern",
        "timeline",
        "observation",
        "question",
        "expert question",
      ].indexOf(edit[1]),
    );
  const hindi =
    /^(समस्या|अवधि|निरीक्षण|सवाल|concern|timeline|observation|question) (?:बदलो|badlo)$/.exec(
      s,
    );
  if (hindi)
    return (
      [
        "समस्या",
        "अवधि",
        "निरीक्षण",
        "सवाल",
        "concern",
        "timeline",
        "observation",
        "question",
      ].indexOf(hindi[1]) % 4
    );
  return null;
}

// Only read worker-confirmed sources. Stay below the local synthesizer's 380-character limit.
export function reportSpeech(task: Task, hindi: boolean) {
  const rows: string[] = [];
  for (const [i, f] of consultPack.fields.entries()) {
    const field = task.fields[f.id];
    const source = task.evidence.find(
      (e) =>
        e.id === field?.evidenceId && e.stepId === f.stepId && !e.supersededBy,
    );
    if (
      !source ||
      field.state !== "confirmed" ||
      source.transcript !== field.value
    )
      continue;
    const label = hindi ? ["समस्या", "अवधि", "निरीक्षण", "सवाल"][i] : f.label;
    if (source.label !== "Timeline from confirmed concern")
      rows.push(label + ". " + field.value + ".");
    for (const photo of task.evidence.filter(
      (e) => e.type === "photo" && e.stepId === f.stepId && !e.supersededBy,
    )) {
      const marks = photo.photoReview?.checked
        ? photo.photoReview.marks
            .filter((m) => m.kind !== "manual")
            .map((m) => m.value)
        : [];
      rows.push(
        (hindi ? "फ़ोटो संलग्न है। " : "Photo attached. ") +
          (marks.length
            ? (hindi ? "आपने जाँचा। " : "You checked. ") + marks.join(", ") + "."
            : ""),
      );
    }
  }
  return speechChunks(rows);
}
export function speechChunks(rows: string[]) {
  const chunks: string[] = [];
  for (const row of rows) {
    for (const word of row.split(/\s+/)) {
      if (!word) continue;
      if (!chunks.length || chunks.at(-1)!.length + word.length >= 330)
        chunks.push("");
      let rest = word;
      while (rest.length > 330) {
        chunks[chunks.length - 1] = rest.slice(0, 330);
        rest = rest.slice(330);
        chunks.push("");
      }
      const last = chunks.length - 1;
      chunks[last] = (chunks[last] + " " + rest).trim();
    }
  }
  return chunks;
}

export function revision(task: Task) {
  return JSON.stringify([
    task.sharedVersion,
    task.updatedAt,
    task.evidence.map((e) => e.id),
    task.state,
  ]);
}
