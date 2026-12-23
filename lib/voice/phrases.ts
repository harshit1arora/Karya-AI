// ---------------------------------------------------------------------------
// Deterministic voice-intent phrases (used on both server and client).
// These are the fallback when the language model is unavailable, and a
// cross-check when it is not: a short "haan" must never depend on a model.
// ---------------------------------------------------------------------------

export type VoiceIntent =
  | "observation"
  | "confirm_yes"
  | "confirm_no"
  | "question"
  | "authority"
  | "next_step"
  | "repeat"
  | "other";

const YES = [
  "yes", "yeah", "yep", "yup", "correct", "right", "ok", "okay", "confirm", "confirmed", "true", "sure",
  "haan", "han", "haa", "ha", "ji", "ji haan", "sahi", "sahi hai", "theek", "thik", "theek hai", "bilkul", "barabar",
  "हाँ", "हां", "हा", "जी", "जी हाँ", "सही", "सही है", "ठीक", "ठीक है", "बिलकुल", "बिल्कुल", "हो", "होय", "बरोबर",
  "ஆம்", "ஆமாம்", "சரி", "అవును", "సరే", "హా", "হ্যাঁ", "হ্যা", "ঠিক", "ঠিক আছে", "હા", "બરાબર", "ಹೌದು", "ಸರಿ",
  "അതെ", "ശരി", "ਹਾਂ", "ਜੀ", "ਠੀਕ", "ହଁ", "ଠିକ",
];

const NO = [
  "no", "nope", "wrong", "incorrect", "not correct", "false", "galat", "nahi", "nahin", "nai", "na", "mat",
  "नहीं", "नही", "ना", "गलत", "ग़लत", "नाही", "चूक",
  "இல்லை", "தவறு", "కాదు", "లేదు", "తప్పు", "না", "ভুল", "ના", "ખોટું", "ಇಲ್ಲ", "ತಪ್ಪು", "ഇല്ല", "തെറ്റ്",
  "ਨਹੀਂ", "ਗਲਤ", "ନା", "ଭୁଲ",
];

const NEXT = [
  "next", "next step", "go ahead", "move on", "continue", "done", "aage", "aage badho", "aage chalo", "agla", "agla step",
  "आगे", "अगला", "अगले", "आगे बढ़ो", "आगे बढ़िए", "आगे बढ़ें", "आगे चलो", "आगे चलिए", "अगला चरण", "अगले चरण", "हो गया", "ho gaya",
  "पुढे", "पुढं", "அடுத்து", "அடுத்தது", "తదుపరి", "తర్వాత", "পরের", "পরেরটা", "આગળ", "ಮುಂದೆ", "അടുത്തത്", "ਅੱਗੇ", "ଆଗକୁ",
];

const REPEAT = [
  "repeat", "again", "say again", "pardon", "what did you say", "dobara", "phir se", "fir se", "kya bola",
  "दोबारा", "फिर से", "फिरसे", "क्या बोला", "पुन्हा", "மீண்டும்", "మళ్ళీ", "আবার",
];

const WAIT = [
  "wait", "one minute", "one second", "hold on", "stop", "pause", "ruko", "ruk jao", "ek minute", "ek second", "thoda ruko",
  "रुको", "रुकिए", "रुक जाओ", "एक मिनट", "एक सेकंड", "थोड़ा रुको", "बस", "थांबा", "நில்லு", "ఆగు", "দাঁড়াও", "থামো",
];

/** "ek minute ruko" — the worker needs a moment; the copilot should pause, not answer. */
export function isWait(text: string): boolean {
  if (/[?？]/.test(text)) return false;
  const request = norm(text).replace(/^please | please$/g,"");
  return WAIT.some(w => norm(w) === request) || /^(ek minute ruko|एक मिनट रुको|बस करो|stop listening)$/.test(request);
}

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[.,!?।॥"'“”‘’()\-–—:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function questionOrNegatedControl(text:string) {
  const t=norm(text);
  return /[?？]/.test(text) || /^(is|are|can|should|could|do|did|does|kya|क्या) /.test(t)
    || (/(?:^| )(?:not|never|don t|dont|no|nahi|nahin|mat|नहीं|मत)(?: |$)/.test(t)
      && /(?:^| )(?:done|next|continue|confirm|yes|ready|आगे|अगला|हो गया|aage|ho gaya)(?: |$)/.test(t));
}

export function quickIntent(text: string): VoiceIntent | null {
  const t = norm(text);
  if (!t || questionOrNegatedControl(text)) return null;
  if (/^(?:no|nahi|nahin|नहीं|नही) \p{N}+(?: \p{N}+)? (?:galat|wrong|incorrect|गलत)(?: hai| है)?$/u.test(t)) return "confirm_no";
  const exact = (phrases:string[]) => phrases.some(p=>norm(p)===t);
  if (exact(NO) || /^(?:(?:no|nahi|nahin|नहीं|नही|[\p{N}]+) )?(?:is )?(?:wrong|incorrect|galat|गलत|not correct)(?: hai| है)?$/u.test(t)) return "confirm_no";
  if (exact(YES) || /^(yes please|yes correct|haan ji|haan sahi hai|जी सही है|that's right|yes that s right|that s right|हाँ सही है)$/.test(t)) return "confirm_yes";
  const request = t.replace(/^(?:okay|ok|ठीक है|please) | please$/g,"");
  if (NEXT.some(p=>norm(p)===request)) return "next_step";
  if (exact(REPEAT)) return "repeat";
  return null;
}

// ---- Speakable text --------------------------------------------------------

const UNIT_WORDS: Record<string, { en: string; hi: string }> = {
  "°C": { en: "degree Celsius", hi: "डिग्री सेल्सियस" },
  "mm/s": { en: "millimetre per second", hi: "मिलीमीटर प्रति सेकंड" },
  "MΩ": { en: "megaohm", hi: "मेगा ओम" },
  V: { en: "volt", hi: "वोल्ट" },
  h: { en: "hours", hi: "घंटे" },
};

export function unitWords(unit: string | undefined, lang: string): string {
  if (!unit) return "";
  const u = UNIT_WORDS[unit];
  if (!u) return unit;
  return lang === "hi-IN" ? u.hi : u.en;
}

/** Turn on-screen copy into something a TTS voice reads naturally. */
export function speakable(text: string, lang: string): string {
  const hi = lang === "hi-IN";
  return text
    .replace(/⚠|✓|○|•|→|←|★/g, "")
    .replace(/(\d)\s*°C/g, `$1 ${hi ? "डिग्री सेल्सियस" : "degree Celsius"}`)
    .replace(/(\d)\s*mm\/s/g, `$1 ${hi ? "मिलीमीटर प्रति सेकंड" : "millimetre per second"}`)
    .replace(/(\d)\s*MΩ/g, `$1 ${hi ? "मेगा ओम" : "megaohm"}`)
    .replace(/(\d)\s*V\b/g, `$1 ${hi ? "वोल्ट" : "volt"}`)
    .replace(/(\d)\s*h\b/g, `$1 ${hi ? "घंटे" : "hours"}`)
    .replace(/\s*=\s*/g, " ")
    .replace(/\s*·\s*/g, ", ")
    .replace(/\s*—\s*/g, ", ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Split a reply into sentence-sized pieces (≤ ~220 chars) for faster first audio. */
export function splitForSpeech(text: string): string[] {
  const sentences = text.split(/(?<=[.!?।])\s+/).map((p) => p.trim()).filter(Boolean);
  const pieces: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= 110) {
      pieces.push(sentence);
      continue;
    }
    // long sentence: break at commas so the first audio arrives quickly
    let buf = "";
    for (const part of sentence.split(/(?<=[,،])\s+/)) {
      if (buf && buf.length + part.length > 90) {
        pieces.push(buf);
        buf = part;
      } else buf = buf ? `${buf} ${part}` : part;
    }
    if (buf) pieces.push(buf);
  }
  const out: string[] = [];
  for (const p of pieces) {
    const prev = out[out.length - 1];
    // keep the first chunk short (fast start); merge tiny fragments after it
    if (prev && out.length > 1 && prev.length + p.length < 220) out[out.length - 1] = `${prev} ${p}`;
    else if (prev && prev.length < 18 && prev.length + p.length < 70) out[out.length - 1] = `${prev} ${p}`;
    else out.push(p);
  }
  return out.length ? out : [text];
}

