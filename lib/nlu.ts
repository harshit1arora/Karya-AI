import type { ExtractedValue, LangCode } from "./types";

// ---------------------------------------------------------------------------
// Deterministic field extractor ("simulated NLU" in demo mode).
//
// This is deliberately NOT a black box: every value comes from a named regex
// rule, every extraction carries the rule that produced it and a confidence
// derived from the pattern strength. It runs offline, is testable, and never
// invents a value it could not match. When SARVAM_API_KEY is configured the
// same interface is filled by the server-side Sarvam adapter instead.
// ---------------------------------------------------------------------------

const WORD_NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
};

const DEVA_DIGITS = "०१२३४५६७८९";

export function normalizeDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));
}

/**
 * Convert spoken English number words to digits: "seventy-eight" -> 78,
 * "seventy eight" -> 78, "two hundred" -> 200.
 * Hyphenated chains are summed first, then adjacent tens/units are merged.
 */
export function wordsToNumbers(input: string): string {
  let t = input.toLowerCase();

  // hyphenated chains: "seventy-eight"
  t = t.replace(/\b([a-z]+(?:-[a-z]+)+)\b/g, (match) => {
    const parts = match.split("-");
    if (!parts.every((p) => p in WORD_NUMBERS)) return match;
    return String(parts.reduce((a, p) => a + WORD_NUMBERS[p], 0));
  });

  // single words: "eight" -> 8
  t = t.replace(/\b([a-z]+)\b/g, (m) => (m in WORD_NUMBERS ? String(WORD_NUMBERS[m]) : m));

  // "70 8" -> 78 (spoken tens + unit as separate words)
  t = t.replace(/\b([2-9]0)\s([1-9])\b/g, (_m, a: string, b: string) => String(Number(a) + Number(b)));
  // "2 100" -> 200
  t = t.replace(/\b([1-9])\s(100)\b/g, (_m, a: string) => String(Number(a) * 100));
  // spoken decimals: "13 point 4", "13 पॉइंट 4", "13 दशमलव 4" -> 13.4
  t = t.replace(/\b(\d+)\s*(?:point|pt|पॉइंट|पॉइन्ट|प्वाइंट|दशमलव|dashamlav)\s*(\d+)\b/giu, (_m, a: string, b: string) => `${a}.${b}`);

  return t;
}

export interface LangDetection {
  lang: LangCode;
  mixed: boolean;
  script: "devanagari" | "latin" | "tamil" | "telugu" | "bengali" | "gujarati" | "kannada" | "malayalam" | "gurmukhi" | "other";
  devanagariRatio: number;
  hinglishHits: string[];
}

const HINGLISH_MARKERS = [
  "hai", "hain", "ka", "ki", "ko", "mein", "me", "nahi", "haan", "kya", "thoda",
  "zyada", "dikh", "raha", "rahi", "kar", "karo", "gaya", "bohot", "bahut", "par",
  "ke", "se", "aata", "jaata", "chal", "theek", "accha", "matlab", "abhi", "bhi",
  "tamprature", "tapman", "leakage",
];

const SCRIPT_RANGES: Array<{ script: LangDetection["script"]; re: RegExp; lang: LangCode }> = [
  { script: "devanagari", re: /[\u0900-\u097F]/, lang: "hi-IN" },
  { script: "tamil", re: /[\u0B80-\u0BFF]/, lang: "ta-IN" },
  { script: "telugu", re: /[\u0C00-\u0C7F]/, lang: "te-IN" },
  { script: "bengali", re: /[\u0980-\u09FF]/, lang: "bn-IN" },
  { script: "gujarati", re: /[\u0A80-\u0AFF]/, lang: "gu-IN" },
  { script: "kannada", re: /[\u0C80-\u0CFF]/, lang: "kn-IN" },
  { script: "malayalam", re: /[\u0D00-\u0D7F]/, lang: "ml-IN" },
  { script: "gurmukhi", re: /[\u0A00-\u0A7F]/, lang: "pa-IN" },
];

export function detectLanguage(text: string): LangDetection {
  const t = text.toLowerCase();
  const letters = (t.match(/\S/g) ?? []).length || 1;
  const deva = (t.match(/[\u0900-\u097F]/g) ?? []).length;
  const devanagariRatio = deva / letters;

  const hits = HINGLISH_MARKERS.filter((m) => new RegExp(`\\b${m}\\b`).test(t));

  if (devanagariRatio > 0.05) {
    return {
      lang: "hi-IN",
      mixed: /[a-z]{3,}/.test(t) && devanagariRatio < 0.6,
      script: "devanagari",
      devanagariRatio,
      hinglishHits: hits,
    };
  }
  for (const s of SCRIPT_RANGES) {
    if (s.script === "devanagari") continue;
    if (s.re.test(t)) {
      return { lang: s.lang, mixed: /[a-z]{3,}/.test(t), script: s.script, devanagariRatio, hinglishHits: hits };
    }
  }
  if (hits.length >= 2) {
    return { lang: "hi-IN", mixed: true, script: "latin", devanagariRatio, hinglishHits: hits };
  }
  return { lang: "en-IN", mixed: false, script: "latin", devanagariRatio, hinglishHits: hits };
}

function toNumber(raw: string): number {
  return Number(raw.replace(/[^0-9.]/g, ""));
}

interface Rule {
  fieldId: string;
  rule: string;
  patterns: Array<{ re: RegExp; confidence: number; unit?: string; cast?: (s: string) => string | number }>;
  keywordOnly?: { re: RegExp; confidence: number; unit?: string };
}

const RULES: Rule[] = [
  {
    fieldId: "motor_temperature",
    rule: "temperature/unit-explicit",
    patterns: [
      {
        re: /(\d{2,3}(?:\.\d)?)\s*(?:°|deg\.?|degree[s]?|डिग्री)\s*(?:c\b|celsius|centigrade|सेल्सियस|सेंटीग्रेड)?/i,
        confidence: 0.94,
        unit: "°C",
        cast: toNumber,
      },
      {
        re: /(?:temperature|temp|तापमान|टेम्परेचर|tamprature|tapman)\D{0,18}?(\d{2,3}(?:\.\d)?)/i,
        confidence: 0.78,
        unit: "°C",
        cast: toNumber,
      },
      {
        re: /(\d{2,3}(?:\.\d)?)\s*(?:c\b)/i,
        confidence: 0.6,
        unit: "°C",
        cast: toNumber,
      },
    ],
  },
  {
    fieldId: "supply_voltage",
    rule: "voltage/unit-explicit",
    patterns: [
      {
        re: /(\d{2,3}(?:\.\d)?)\s*(?:v\b|volt[s]?|वोल्ट)/i,
        confidence: 0.93,
        unit: "V",
        cast: toNumber,
      },
      {
        re: /(?:voltage|वोल्टेज|supply)\D{0,16}?(\d{2,3}(?:\.\d)?)/i,
        confidence: 0.76,
        unit: "V",
        cast: toNumber,
      },
    ],
  },
  {
    fieldId: "vibration",
    rule: "vibration/unit-explicit",
    patterns: [
      {
        re: /(\d{1,2}(?:\.\d{1,2})?)\s*(?:mm\s*\/\s*s|mm\s*per\s*second|मिमी\s*\/?\s*सेकंड)/i,
        confidence: 0.92,
        unit: "mm/s",
        cast: toNumber,
      },
      {
        re: /(?:vibration|कंपन|kampan|वाइब्रेशन|vibrashan)\D{0,16}?(\d{1,2}(?:\.\d{1,2})?)/i,
        confidence: 0.74,
        unit: "mm/s",
        cast: toNumber,
      },
    ],
  },
  {
    fieldId: "run_hours",
    rule: "run-hours/duration",
    patterns: [
      {
        re: /(\d{1,6})\s*(?:hours?|hrs?|घंटे|घंटा|घंटो|ghant[ae]|ghanto)/i,
        confidence: 0.88,
        unit: "h",
        cast: toNumber,
      },
    ],
  },
  {
    fieldId: "insulation_resistance",
    rule: "insulation/megohm",
    patterns: [
      {
        re: /(\d{1,4}(?:\.\d+)?)\s*(?:mω|mega\s*-?\s*ohms?|megohms?|मेगा\s*ओम)/i,
        confidence: 0.9,
        unit: "MΩ",
        cast: toNumber,
      },
    ],
  },
  {
    fieldId: "equipment_id",
    rule: "equipment-id/token",
    patterns: [
      {
        re: /(?:equipment\s*id|asset\s*(?:id|tag)|nameplate|serial\s*(?:no\.?|number)?|model)\s*(?:is|hai|है|:|-)?\s*([A-Z]{2,5}[\s\-]?\d{2,6}[A-Z0-9]*)/i,
        confidence: 0.9,
        cast: (s) => s.toUpperCase().replace(/\s+/g, "-"),
      },
      {
        re: /\b([A-Z]{2,5}-\d{2,6})\b/,
        confidence: 0.82,
        cast: (s) => s.toUpperCase(),
      },
    ],
  },
];

export interface ExtractionResult {
  values: ExtractedValue[];
  normalized: string;
  language: LangDetection;
  latencyMs: number;
}

/** Main entry point: transcript in, evidence-linked candidate values out. */
export function extract(transcript: string, opts?: { noisy?: boolean }): ExtractionResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const normalized = wordsToNumbers(normalizeDigits(transcript));
  const language = detectLanguage(transcript);
  const values: ExtractedValue[] = [];

  for (const rule of RULES) {
    for (const p of rule.patterns) {
      const m = normalized.match(p.re);
      if (!m) continue;
      const raw = m[1] ?? m[0];
      const cast = p.cast ?? ((s: string) => s);
      const value = cast(raw);
      if (value === "" || (typeof value === "number" && !Number.isFinite(value))) continue;
      values.push({
        fieldId: rule.fieldId,
        value,
        unit: p.unit,
        confidence: opts?.noisy ? Math.max(0.35, p.confidence - 0.22) : p.confidence,
        matchedText: m[0].trim(),
        rule: rule.rule,
      });
      break; // first (strongest) matching pattern wins per field
    }
  }

  // ---- leakage: negation first, then severity --------------------------
  const leakText = normalized;
  const negBefore = /(?:no|not|nahi|नहीं|koi\s+nahi|bilkul\s+nahi|zero|without)\s*(?:any\s*)?(?:oil\s*)?(?:leak|leakage|रिसाव|रिस)\w*/i;
  // Hindi word order: "leakage nahi hai" / "रिसाव नहीं है"
  const negAfter = /(?:leak|leakage|रिसाव|रिस)\w*\s*(?:nahi|nahin|nhi|नहीं|नही)/i;
  const negRe = new RegExp(`${negBefore.source}|${negAfter.source}`, "i");
  const leakRe = /(?:leak|leakage|रिसाव|रिस|tapak|टपक|oil\s*nikal)/i;
  if (negRe.test(leakText)) {
    values.push({
      fieldId: "oil_leakage",
      value: "none",
      confidence: 0.9,
      matchedText: (leakText.match(negRe) ?? [""])[0].trim(),
      rule: "leakage/negation",
    });
  } else if (leakRe.test(leakText)) {
    const majorRe = /(?:major|heavy|severe|bad|zyada|ज्यादा|बहुत|bahut|bohot)/i;
    const minorRe = /(?:minor|small|slight|thoda|थोड़ा|halka|हल्का)/i;
    const value = majorRe.test(leakText) ? "major" : minorRe.test(leakText) ? "minor" : "minor";
    values.push({
      fieldId: "oil_leakage",
      value,
      confidence: majorRe.test(leakText) || minorRe.test(leakText) ? 0.86 : 0.7,
      matchedText: (leakText.match(leakRe) ?? [""])[0].trim(),
      rule: majorRe.test(leakText) ? "leakage/severity-major" : "leakage/severity-minor",
    });
  }

  // ---- site confirmation ----------------------------------------------
  if (/(?:site|साइट)\s*(?:pe|par|पर)?\s*(?:pahunch|reached|confirm|पहुंच|पहुँच)/i.test(leakText) ||
      /(?:yes|haan|हाँ|ha)\s*,?\s*(?:i\s*am\s*)?(?:at|par|पर)\s*(?:the\s*)?site/i.test(leakText)) {
    values.push({
      fieldId: "site_confirmed",
      value: "true",
      confidence: 0.85,
      matchedText: "site confirmation phrase",
      rule: "site/confirmation-phrase",
    });
  }

  const latencyMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
  return { values, normalized, language, latencyMs: Math.round(latencyMs * 100) / 100 };
}

// ---------------------------------------------------------------------------
// Authority-boundary intent detection.
// ---------------------------------------------------------------------------

const EXTRA_ESCALATION = [
  "is it safe", "is this safe", "can i operate", "can we operate", "can i run",
  "is it fit", "guarantee", "guaranteed", "certified", "ok to use", "okay to use",
  "should i shut", "how long will it last", "will it fail", "chala sakte hain",
  "theek hai kya", "sahi hai kya", "problem to nahi",
  "is it okay to", "is it ok to", "okay to restart", "ok to restart", "can i restart", "can we restart",
  "should i restart", "should we run", "safe hai", "chalu kar sakte",
  "चालू कर सकते", "चालू रखना", "चला सकता", "ठीक है क्या",
];

export interface EscalationDetection {
  isEscalation: boolean;
  phrase: string;
  qualification: string;
  reason: string;
}

const QUALIFICATIONS: Array<{ re: RegExp; qualification: string; reason: string }> = [
  { re: /(pump|motor|bearing|vibration|temperature|leak|oil|rotating|mechanical|पंप|मोटर)/i, qualification: "Mechanical maintenance engineer (rotating equipment)", reason: "Rotating-equipment condition and fitness decisions require a mechanical engineer." },
  { re: /(pressure|valve|pipe|boiler|compressor|steam|दबाव|प्रेशर|वाल्व)/i, qualification: "Pressure systems / mechanical engineer", reason: "Pressure release and isolation decisions require a qualified mechanical engineer." },
  { re: /(electric|voltage|insulation|shock|विद्युत|करंट)/i, qualification: "Licensed electrical engineer / supervisor", reason: "Electrical safety falls outside worker and copilot authority." },
  { re: /(structure|structural|foundation|crack|load|ढांचा|संरचना)/i, qualification: "Structural engineer", reason: "Structural adequacy is a regulated professional judgement." },
  { re: /(fire|गैस|gas|explos)/i, qualification: "Fire & safety officer", reason: "Fire and gas safety require a certified professional." },
  { re: /(legal|law|contract|कानून)/i, qualification: "Legal counsel", reason: "Legal interpretation is outside the copilot's authority." },
  { re: /(medical|health|injur|चोट|दवा)/i, qualification: "Medical professional", reason: "Medical judgement is outside the copilot's authority." },
  { re: /(money|cost|payment|claim|insurance|बीमा|पैसा)/i, qualification: "Finance / claims reviewer", reason: "Financial decisions are outside the copilot's authority." },
];

const BARE_TRIGGERS = new Set(["safe", "safety", "surakshit", "सुरक्षित", "suraksha", "theek hai kya", "ठीक है क्या"]);

/** "safe" in ordinary speech is not a request for a verdict — require a question shape. */
function looksLikeQuestion(t: string): boolean {
  return /\?|\bkya\b|क्या|can\s|should\s|whether|chalu|operate|rakh|sakte|sakta|ok to|okay to/i.test(t);
}

/** Which qualified professional an authority-sensitive request belongs to. */
export function qualificationFor(text: string): { qualification: string; reason: string } {
  const q = QUALIFICATIONS.find((x) => x.re.test(text.toLowerCase()));
  return {
    qualification: q?.qualification ?? "Qualified service professional",
    reason: q?.reason ?? "Operational safety and certification decisions require a qualified professional.",
  };
}

export function detectEscalation(
  text: string,
  triggers: string[] = [],
): EscalationDetection {
  const t = text.toLowerCase();
  const all = [...triggers.map((x) => x.toLowerCase()), ...EXTRA_ESCALATION];
  const question = looksLikeQuestion(t);
  const operation = t.match(/\b(?:can|should|may|could) (?:i|we) (?:stop|start|restart|run|operate|switch off) (?:the |this |my )?(?:motor|machine|pump|equipment)\b/);
  const hit = operation?.[0] || all.find((p) => (t.includes(p) && (!BARE_TRIGGERS.has(p) || question)));
  if (!hit) {
    return { isEscalation: false, phrase: "", qualification: "", reason: "" };
  }
  const q = QUALIFICATIONS.find((x) => x.re.test(t));
  return {
    isEscalation: true,
    phrase: hit,
    qualification: q?.qualification ?? "Qualified service professional",
    reason:
      q?.reason ??
      "Operational safety and certification decisions require a qualified professional.",
  };
}

/** Which required numeric fields for a step were not found in the utterance. */
export function missingFieldsForStep(
  stepFieldIds: string[],
  found: ExtractedValue[],
): string[] {
  const foundIds = new Set(found.map((f) => f.fieldId));
  return stepFieldIds.filter((id) => !foundIds.has(id));
}

/** Whether the extractor is confident enough to auto-fill without asking. */
export function needsConfirmation(value: ExtractedValue): boolean {
  return (value.confidence ?? 0) < 0.9;
}

export function confidenceLabel(c: number | null): "high" | "medium" | "low" | "unavailable" {
  if (c === null) return "unavailable";
  if (c >= 0.9) return "high";
  if (c >= 0.7) return "medium";
  return "low";
}
