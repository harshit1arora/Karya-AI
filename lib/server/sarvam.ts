import "server-only";

// ---------------------------------------------------------------------------
// Server-side Sarvam client. The API key never leaves the server.
// Every call has a hard timeout and one retry on transient failures
// (429 / 5xx / network), so a single slow request cannot hang a voice turn.
// ---------------------------------------------------------------------------

const BASE = "https://api.sarvam.ai";

export const MODELS = {
  stt: "saaras:v4",
  tts: "bulbul:v3",
  llm: "sarvam-105b",
  conversation:"sarvam-105b-conversations",
  translate: "sarvam-translate:v1",
} as const;

/** Languages Sarvam STT/TTS/translate all support. */
export const SUPPORTED_LANGS = [
  "hi-IN", "en-IN", "bn-IN", "ta-IN", "te-IN", "mr-IN", "gu-IN", "kn-IN", "ml-IN", "pa-IN", "od-IN",
] as const;

export function sarvamKey(): string | null {
  const k = process.env.SARVAM_API_KEY?.trim();
  return k ? k : null;
}

export class SarvamError extends Error {
  constructor(public status: number, public detail: unknown, message?: string) {
    super(message ?? `Sarvam request failed (${status})`);
  }
}

async function call(path: string, init: RequestInit, timeoutMs: number, retries = 1): Promise<Response> {
  const key = sarvamKey();
  if (!key) throw new SarvamError(503, null, "SARVAM_API_KEY is not configured");
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(BASE + path, {
        ...init,
        headers: { ...(init.headers ?? {}), "api-subscription-key": key },
        signal: ctrl.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (attempt < retries) continue;
    }
  }
  throw new SarvamError(504, String(lastErr), "Sarvam did not respond in time");
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text.slice(0, 500) };
  }
}

function providerMessage(j: Record<string, unknown>): string {
  const err = j.error as { message?: string } | string | undefined;
  if (typeof err === "string") return err;
  if (err?.message) return err.message;
  return typeof j.message === "string" ? j.message : "";
}

// ---- Speech to text -------------------------------------------------------

export interface SttOut {
  transcript: string;
  languageCode: string;
  languageProbability?: number;
  requestId?: string;
}

export const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/aac": "aac",
};

export async function speechToText(file: Blob, languageCode: string | null): Promise<SttOut> {
  const mime = (file.type || "audio/webm").split(";")[0].trim();
  const form = new FormData();
  form.append("file", file, `note.${EXT[mime] ?? "webm"}`);
  form.append("model", MODELS.stt);
  // codemix keeps English technical words in Latin script and writes numbers
  // as digits ("78°", "412 V"), which is exactly what field readings need.
  form.append("mode", "codemix");
  form.append("language_code", languageCode && (SUPPORTED_LANGS as readonly string[]).includes(languageCode) ? languageCode : "unknown");
  const res = await call("/speech-to-text", { method: "POST", body: form }, 20000);
  const j = await readJson(res);
  if (!res.ok) throw new SarvamError(res.status, j, providerMessage(j) || "Speech-to-text failed");
  return {
    transcript: String(j.transcript ?? "").trim(),
    languageCode: String(j.language_code ?? languageCode ?? "unknown"),
    languageProbability: typeof j.language_probability === "number" ? j.language_probability : undefined,
    requestId: typeof j.request_id === "string" ? j.request_id : undefined,
  };
}

// ---- Text to speech -------------------------------------------------------

const SPEAKER: Record<string, string> = {
  "hi-IN": "shubh",
  "en-IN": "shubh",
};

export async function textToSpeech(text: string, languageCode: string, speaker?: string): Promise<string> {
  const res = await call(
    "/text-to-speech",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        target_language_code: languageCode,
        model: MODELS.tts,
        speaker: speaker ?? SPEAKER[languageCode] ?? "shubh",
        pace: 1.05,
        output_audio_codec: "mp3",
      }),
    },
    20000,
  );
  const j = await readJson(res);
  if (!res.ok) throw new SarvamError(res.status, j, providerMessage(j) || "Text-to-speech failed");
  const audios = (j.audios as string[] | undefined) ?? [];
  if (!audios.length) throw new SarvamError(502, j, "Text-to-speech returned no audio");
  return audios[0];
}

// ---- Translation ----------------------------------------------------------

const translateCache = new Map<string, string>();

export async function translate(text: string, source: string, target: string): Promise<string> {
  if (!text.trim() || source === target) return text;
  const key = `${source}>${target}:${text}`;
  const hit = translateCache.get(key);
  if (hit) return hit;
  const res = await call(
    "/translate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input: text.slice(0, 1900),
        source_language_code: source,
        target_language_code: target,
        model: MODELS.translate,
      }),
    },
    12000,
  );
  const j = await readJson(res);
  if (!res.ok) throw new SarvamError(res.status, j, providerMessage(j) || "Translation failed");
  const out = typeof j.translated_text==="string" ? j.translated_text.trim() : "";
  if (!out) throw new Error("Empty translation");
  if (translateCache.size > 500) translateCache.clear();
  translateCache.set(key, out);
  return out;
}

// ---- Chat (structured JSON) ----------------------------------------------

export async function chatJson<T>(system: string, user: string, opts: { maxTokens?: number; timeoutMs?: number; conversation?:boolean } = {}): Promise<T> {
  const res = await call(
    "/v1/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: opts.conversation ? MODELS.conversation : MODELS.llm,
        ...(opts.conversation?{response_format:{type:"json_object"}}:{}),
        // null disables the model's long hidden reasoning: ~0.3 s instead of several seconds
        reasoning_effort: null,
        temperature: 0,
        max_tokens: opts.maxTokens ?? 600,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    },
    opts.timeoutMs ?? 9000,
    0,
  );
  const j = await readJson(res);
  if (!res.ok) throw new SarvamError(res.status, j, providerMessage(j) || "Chat completion failed");
  const content = (j.choices as Array<{ message?: { content?: string | null } }> | undefined)?.[0]?.message?.content ?? "";
  return parseJsonLoose<T>(content);
}

export function parseJsonLoose<T>(content: string): T {
  const cleaned = content.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new SarvamError(502, content.slice(0, 300), "Model did not return JSON");
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}
