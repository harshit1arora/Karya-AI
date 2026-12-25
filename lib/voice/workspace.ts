// Mira and Arin's voice in the connected workspace (/app/live).
// The backend writes each reply; this file only turns it into speech through
// the existing authenticated Sarvam TTS route and builds the lip-sync track.
import type { Profile } from "../professions";
import { speakerFor, mouthTrack } from "./companion";

const CODES: Record<string, string> = {
  English: "en-IN",
  Hindi: "hi-IN",
  Tamil: "ta-IN",
  Telugu: "te-IN",
};

/** The Sarvam language code for the worker's chosen language. */
export function workerLang(profile: Pick<Profile, "language"> | null | undefined): string {
  return CODES[profile?.language ?? ""] ?? "hi-IN";
}

/** The language a reply is actually written in, judged by its script. */
export function scriptLang(text: string, fallback: string): string {
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta-IN";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN";
  if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
  // Latin script: English, or Hinglish that a Hindi voice reads well.
  return fallback === "hi-IN" || fallback === "en-IN" ? fallback : "en-IN";
}

export const MUTE_KEY = "karya-workspace-voice-muted";

/** Speech for one reply: an audio URL plus the mouth track the portrait follows. */
export async function companionSpeech(
  text: string,
  lang: string,
  character: string,
  voice: string | undefined,
  signal: AbortSignal,
) {
  const source = scriptLang(text, lang);
  const res = await fetch("/api/sarvam/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // When the reply's script differs from the worker's language (an English
    // template for a Tamil speaker), the route translates before speaking.
    body: JSON.stringify({
      text: text.slice(0, 1200),
      language_code: lang,
      source_language_code: source,
      speaker: speakerFor(character, voice || "Zira"),
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  const data = (await res.json().catch(() => ({}))) as {
    audioBase64?: string;
    mime?: string;
    mode?: string;
    text?: string;
  };
  signal.throwIfAborted();
  if (!res.ok || data.mode !== "live" || !data.audioBase64) throw Error("Voice unavailable");
  const url = `data:${data.mime || "audio/mpeg"};base64,${data.audioBase64}`;
  return { url, cues: await mouthTrack(url), spoken: data.text || text };
}
