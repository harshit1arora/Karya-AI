import { TASK_PACK, getField } from "./taskpack";
import type { ExtractedValue, LangCode } from "./types";

// ---------------------------------------------------------------------------
// Reply construction for the guided copilot. Deterministic templates so the
// copilot can never invent a value it did not extract.
// ---------------------------------------------------------------------------

function label(fieldId: string, lang: LangCode): string {
  const f = getField(fieldId);
  if (!f) return fieldId;
  return lang === "hi-IN" ? f.labelHi : f.label;
}

function fmtValue(v: ExtractedValue): string {
  return `${v.value}${v.unit ? ` ${v.unit}` : ""}`;
}

export interface ReplyInput {
  extracted: ExtractedValue[];
  lowConfidence: ExtractedValue[];
  missingFieldIds: string[];
  lang: LangCode;
  contradictionCount: number;
  blockingCount: number;
  stepId: string;
  nextStepId?: string;
}

export function buildReply(input: ReplyInput): { text: string; kind: "info" | "confirmation" | "warning" | "prompt" } {
  const hi = input.lang === "hi-IN";
  const parts: string[] = [];

  const confident = input.extracted.filter((e) => !input.lowConfidence.includes(e));
  if (confident.length) {
    const list = confident.map((e) => `${label(e.fieldId, input.lang)} = ${fmtValue(e)}`).join(" · ");
    parts.push(hi ? `दर्ज किया: ${list}` : `Recorded: ${list}`);
  }

  if (input.lowConfidence.length) {
    const list = input.lowConfidence
      .map((e) => `${label(e.fieldId, input.lang)} = ${fmtValue(e)}`)
      .join(" · ");
    parts.push(
      hi
        ? `यह अस्पष्ट था, कृपया पुष्टि करें: ${list}`
        : `Not fully clear — please confirm: ${list}`,
    );
  }

  if (input.contradictionCount > 0) {
    parts.push(
      hi
        ? `⚠ ${input.contradictionCount} विरोधाभास मिला। दोनों स्रोत सुरक्षित हैं — आपको बताना होगा कौन सा सही है।`
        : `⚠ ${input.contradictionCount} contradiction(s) found. Both sources are kept — you must say which is correct.`,
    );
  }

  if (input.missingFieldIds.length) {
    const list = input.missingFieldIds.map((id) => label(id, input.lang)).join(", ");
    parts.push(hi ? `अभी बाकी है: ${list}` : `Still needed: ${list}`);
  }

  if (!input.extracted.length) {
    const list = input.missingFieldIds.map((id) => label(id, input.lang)).join(", ");
    parts.push(
      hi
        ? `मुझे कोई मान नहीं मिला। कृपया धीरे बोलिए, जैसे "तापमान अठहत्तर डिग्री सेल्सियस है"। बाकी: ${list}`
        : `I could not pick out a value. Please say it again, for example "temperature is seventy eight degrees celsius". Still needed: ${list}`,
    );
  }

  if (input.blockingCount > 0 && !input.missingFieldIds.length) {
    parts.push(
      hi
        ? `${input.blockingCount} नियम विफल हैं — सत्यापन केंद्र में देखें। मैं कोई अनुमान नहीं लगाऊँगा।`
        : `${input.blockingCount} rule(s) failing — see the Validation Centre. I will not guess a value.`,
    );
  }

  const kind =
    input.contradictionCount > 0
      ? "warning"
      : input.lowConfidence.length > 0
        ? "confirmation"
        : input.extracted.length === 0
          ? "prompt"
          : "info";

  return { text: parts.join("  "), kind };
}

export function stepFields(stepId: string): string[] {
  const step = TASK_PACK.steps.find((s) => s.id === stepId);
  return step ? step.fieldIds : [];
}

export function nextStepId(stepId: string): string | undefined {
  const idx = TASK_PACK.steps.findIndex((s) => s.id === stepId);
  if (idx < 0 || idx === TASK_PACK.steps.length - 1) return undefined;
  return TASK_PACK.steps[idx + 1].id;
}
