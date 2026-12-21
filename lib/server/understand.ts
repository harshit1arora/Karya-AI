import "server-only";

import { TASK_PACK, getField, getStep } from "@/lib/taskpack";
import { detectEscalation, extract, normalizeDigits, qualificationFor, wordsToNumbers } from "@/lib/nlu";
import { quickIntent, type VoiceIntent } from "@/lib/voice/phrases";
import type { ExtractedValue, FieldSpec } from "@/lib/types";
import { chatJson, sarvamKey } from "./sarvam";

// ---------------------------------------------------------------------------
// Turn understanding = deterministic rules + a grounded language model.
//
//  1. The regex extractor always runs (offline-safe, explainable).
//  2. Sarvam-105B reads the same transcript against the task-pack schema and
//     returns values *with the exact words it took them from*.
//  3. Every model value is checked on the server: the field must exist, the
//     type/enum must match and the quoted words must really be in the
//     transcript. Anything that fails is dropped, never "fixed".
//  4. Where rules and model agree, confidence is high. Where only the model
//     found a value, or they disagree, the copilot reads it back and asks.
// ---------------------------------------------------------------------------

export interface UnderstandInput {
  transcript: string;
  lang: string;
  stepId: string;
  pending?: Array<{ fieldId: string; value: string | number; unit?: string }>;
  /** What the current step still needs, as shown to the worker. */
  missing?: string[];
}

export interface Understanding {
  intent: VoiceIntent;
  values: ExtractedValue[];
  answer?: string;
  escalation: { phrase: string; qualification: string; reason: string } | null;
  engine: "sarvam-105b+rules" | "rules";
  disagreements: string[];
  llmMs: number | null;
  llmError?: string;
}

interface LlmValue {
  field?: string;
  value?: unknown;
  unit?: string;
  quote?: string;
}

interface LlmOut {
  intent?: string;
  values?: LlmValue[];
  answer?: string;
}

const INTENTS: VoiceIntent[] = ["observation", "confirm_yes", "confirm_no", "question", "authority", "next_step", "repeat", "other"];

// ---- grounding helpers -----------------------------------------------------

function plain(text: string): string {
  return wordsToNumbers(normalizeDigits(text))
    .toLowerCase()
    .normalize("NFC")
    .replace(/[,!?।"'“”‘’()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function alnum(text: string): string {
  return normalizeDigits(text).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function quoteIsGrounded(quote: string, transcript: string): boolean {
  const q = plain(quote);
  const t = plain(transcript);
  if (!q) return false;
  if (t.includes(q)) return true;
  if (alnum(transcript).includes(alnum(quote))) return true;
  const qTokens = q.split(" ").filter(Boolean);
  const tTokens = new Set(t.split(" "));
  const hits = qTokens.filter((w) => tTokens.has(w)).length;
  return qTokens.length > 0 && hits / qTokens.length >= 0.75;
}

function numbersIn(text: string): number[] {
  const t = plain(text);
  return (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
}

function sameValue(a: string | number, b: string | number): boolean {
  if (typeof a === "number" || typeof b === "number") {
    const x = Number(a);
    const y = Number(b);
    return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) < 1e-6;
  }
  return alnum(String(a)) === alnum(String(b));
}

/** Validate one model value against the schema and the transcript. */
function validate(v: LlmValue, transcript: string): { value: ExtractedValue; strong: boolean } | null {
  const spec: FieldSpec | undefined = v.field ? getField(v.field) : undefined;
  if (!spec || spec.sourceKind === "calculated") return null;
  const quote = typeof v.quote === "string" ? v.quote.trim() : "";
  if (!quote || !quoteIsGrounded(quote, transcript)) return null;

  let value: string | number;
  let strong = false;
  if (spec.type === "number") {
    // a number must actually contain digits: "high" / "zyada" must never become 0
    const rawNum = typeof v.value === "number" ? String(v.value) : String(v.value ?? "").trim();
    if (!/\d/.test(rawNum)) return null;
    const n = typeof v.value === "number" ? v.value : Number(rawNum.replace(/[^0-9.\-]/g, ""));
    if (!Number.isFinite(n)) return null;
    if (spec.range && (n < spec.range.min - 1e-9 || n > spec.range.max + 1e-9)) {
      // keep it: the rules engine will flag the hard-range failure for a human
    }
    value = n;
    strong = numbersIn(quote).some((x) => Math.abs(x - n) < 1e-6) || numbersIn(transcript).some((x) => Math.abs(x - n) < 1e-6);
  } else if (spec.type === "enum") {
    const s = String(v.value ?? "").toLowerCase().trim();
    if (!spec.enumOptions?.includes(s)) return null;
    value = s;
    strong = true;
  } else if (spec.type === "boolean") {
    const s = String(v.value ?? "").toLowerCase().trim();
    if (!["true", "false", "yes", "no"].includes(s)) return null;
    value = s === "true" || s === "yes" ? "true" : "false";
    strong = true;
  } else {
    const s = String(v.value ?? "").trim();
    if (!s || s.length > 200) return null;
    // a free-text value must itself be spoken, not paraphrased (IDs especially)
    if (spec.id !== "worker_remarks" && !alnum(transcript).includes(alnum(s))) return null;
    value = spec.id === "worker_remarks" ? s : s.toUpperCase().replace(/\s+/g, "-");
    strong = true;
  }

  return {
    strong,
    value: {
      fieldId: spec.id,
      value,
      unit: spec.unit,
      confidence: strong ? 0.9 : 0.78,
      matchedText: quote,
      rule: "sarvam-105b/grounded",
    },
  };
}

// ---- prompt ----------------------------------------------------------------

function fieldLine(f: FieldSpec): string {
  const bits = [`id=${f.id}`, `label="${f.label}"`, `type=${f.type}`];
  if (f.unit) bits.push(`unit=${f.unit}`);
  if (f.enumOptions) bits.push(`options=${f.enumOptions.join("|")}`);
  if (f.range) bits.push(`valid=${f.range.min}..${f.range.max}`);
  return "- " + bits.join(" ");
}

function systemPrompt(input: UnderstandInput): string {
  const step = getStep(input.stepId) ?? TASK_PACK.steps[0];
  const stepFields = TASK_PACK.fields.filter((f) => step.fieldIds.includes(f.id) && f.sourceKind !== "calculated");
  const otherFields = TASK_PACK.fields.filter((f) => !step.fieldIds.includes(f.id) && f.sourceKind !== "calculated");
  const answerLang = input.lang === "hi-IN" ? "Hindi (Devanagari script, simple spoken Hindi; keep technical words like temperature, voltage in English)" : "simple English";
  return [
    "You are the understanding module of a field-inspection voice copilot used by frontline workers in India.",
    "The worker speaks Hindi, English, Hinglish or another Indian language. The text is a speech-to-text transcript, so expect small recognition errors.",
    "",
    `Current checklist step ${step.order}/${TASK_PACK.steps.length}: "${step.title}". Instruction: ${step.instruction}`,
    step.evidenceRequired.length ? `Photos/documents needed in this step: ${step.evidenceRequired.map((e) => e.label).join(", ")}.` : "",
    input.missing?.length ? `Still needed before this step is complete: ${input.missing.join(", ")}.` : "Everything required in this step is done; the worker can say next.",
    "If the worker asks what to do now, answer about the current step and what is still needed, not later steps.",
    "All steps: " + TASK_PACK.steps.map((s) => `${s.order}. ${s.title}`).join("; "),
    "",
    "Fields of the current step:",
    ...stepFields.map(fieldLine),
    "Other fields (only if clearly spoken):",
    ...otherFields.map(fieldLine),
    input.pending?.length
      ? `The copilot just read back these values and asked the worker to confirm: ${input.pending.map((p) => `${p.fieldId}=${p.value}${p.unit ?? ""}`).join(", ")}.`
      : "",
    "",
    "Return ONLY a JSON object: {\"intent\": string, \"values\": [{\"field\": id, \"value\": number|string, \"unit\": string, \"quote\": string}], \"answer\": string}",
    "intent is one of:",
    "- observation: the worker reports readings, IDs, what they see.",
    "- confirm_yes / confirm_no: the worker answers a read-back with yes/no (haan, sahi hai, nahi, galat...).",
    "- question: the worker asks how to do the task, what is next, what is missing.",
    "- authority: the worker asks for a safety, fitness, certification, approval, legal, medical or financial judgement (e.g. is it safe, can I run/restart it, is this OK to operate). The copilot must never answer these.",
    "- next_step: the worker asks to move on. - repeat: asks to repeat. - other: anything else.",
    "Rules for values:",
    "- Extract only values the worker actually said. Never guess, infer, convert or fill a missing value.",
    "- Qualitative words (high, low, zyada, kam, theek) are NOT numeric values: omit the field.",
    "- quote must be the exact words copied from the transcript that contain the value.",
    "- Numbers as digits (\"athattar\"/\"अठहत्तर\" = 78, \"chaar sau baarah\" = 412, \"terah point chaar\" = 13.4).",
    "- boolean fields: \"true\" or \"false\". enum fields: one of the listed options.",
    "- equipment_id: the ID as spoken, letters uppercase, e.g. PMP-2041.",
    "- worker_remarks: only in step 7 or when the worker explicitly gives a remark.",
    `answer: only for intent=question, at most two short sentences in ${answerLang}, based only on the checklist above. Otherwise empty string. Never give safety or technical verdicts.`,
  ]
    .filter(Boolean)
    .join("\n");
}

// ---- main ------------------------------------------------------------------

export async function understand(input: UnderstandInput): Promise<Understanding> {
  const transcript = input.transcript.trim().slice(0, 1200);
  const rules = extract(transcript);
  const det = detectEscalation(transcript, TASK_PACK.escalationTriggers);
  const quick = quickIntent(transcript);

  let llm: LlmOut | null = null;
  let llmMs: number | null = null;
  let llmError: string | undefined;
  if (sarvamKey()) {
    const t0 = Date.now();
    try {
      llm = await chatJson<LlmOut>(systemPrompt(input), `Transcript: """${transcript}"""`, { maxTokens: 500, timeoutMs: 8000 });
    } catch (e) {
      llmError = e instanceof Error ? e.message : String(e);
    }
    llmMs = Date.now() - t0;
  }

  // ---- merge values ----
  const byField = new Map<string, ExtractedValue>();
  for (const v of rules.values) byField.set(v.fieldId, v);
  const disagreements: string[] = [];

  for (const raw of llm?.values ?? []) {
    const checked = validate(raw, transcript);
    if (!checked) continue;
    const mv = checked.value;
    const rv = byField.get(mv.fieldId);
    if (!rv) {
      byField.set(mv.fieldId, mv);
    } else if (sameValue(rv.value, mv.value)) {
      byField.set(mv.fieldId, { ...rv, confidence: Math.max(rv.confidence ?? 0, 0.96), rule: `${rv.rule} + sarvam-105b` });
    } else {
      disagreements.push(`${mv.fieldId}: rules=${rv.value} model=${mv.value}`);
      // Disagreement is never resolved silently: keep the stronger reading,
      // drop its confidence so the copilot reads it back for confirmation.
      const keep = (rv.confidence ?? 0) >= 0.9 ? rv : mv;
      byField.set(mv.fieldId, { ...keep, confidence: 0.72, rule: `${keep.rule} (disagreement)` });
    }
  }

  // ---- remarks step: the worker's own words are the remark (verbatim, so grounded)
  const step = getStep(input.stepId);
  const llmIntent = llm?.intent as VoiceIntent | undefined;
  if (
    step?.fieldIds.includes("worker_remarks") &&
    !byField.has("worker_remarks") &&
    !det.isEscalation &&
    !quick &&
    llmIntent !== "question" &&
    llmIntent !== "authority" &&
    transcript.replace(/\s+/g, "").length >= 6
  ) {
    const remark = transcript.replace(/^(?:मेरी\s*)?(?:टिप्पणी|remark|remarks|note|comment)\s*(?:है|hai|is)?\s*[:\-–]?\s*/i, "").trim() || transcript;
    byField.set("worker_remarks", {
      fieldId: "worker_remarks",
      value: remark,
      confidence: 0.92,
      matchedText: remark,
      rule: "remarks/verbatim",
    });
  }

  // ---- intent ----
  let intent: VoiceIntent = INTENTS.includes(llm?.intent as VoiceIntent) ? (llm!.intent as VoiceIntent) : "observation";
  if (!llm) intent = byField.size ? "observation" : quick ?? (det.isEscalation ? "authority" : "other");
  if (quick && !byField.size) intent = quick; // short yes/no/next/repeat is decided deterministically
  if (det.isEscalation) intent = "authority";

  let escalation: Understanding["escalation"] = null;
  if (intent === "authority") {
    escalation = det.isEscalation
      ? { phrase: det.phrase, qualification: det.qualification, reason: det.reason }
      : { phrase: "model: out-of-authority request", ...qualificationFor(transcript) };
  }

  let values = [...byField.values()];
  if ((intent === "confirm_yes" || intent === "confirm_no") && values.length && input.pending?.length) {
    // "haan, 78 sahi hai": a yes that only repeats the read-back value is still a yes
    const repeatsPending = values.every((v) => input.pending!.some((p) => p.fieldId === v.fieldId && sameValue(p.value, v.value)));
    if (repeatsPending) values = intent === "confirm_yes" ? [] : values;
  }
  if (intent !== "authority" && intent !== "question" && values.length) intent = "observation";

  const answer = intent === "question" && typeof llm?.answer === "string" ? llm.answer.trim().slice(0, 400) : undefined;

  return {
    intent,
    values,
    answer: answer || undefined,
    escalation,
    engine: llm ? "sarvam-105b+rules" : "rules",
    disagreements,
    llmMs,
    llmError,
  };
}
