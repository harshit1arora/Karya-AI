import type { ExtractedValue } from "./types";

// ---------------------------------------------------------------------------
// Client-side adapter for Sarvam. All credentials stay on the server: the
// browser only talks to /api/sarvam/*. Every response says whether it was
// produced by the live API or by the labelled demo pipeline.
// ---------------------------------------------------------------------------

export interface SttResult {
  transcript: string;
  languageCode: string;
  mode: "live" | "simulated";
  latencyMs: number;
  provider: string;
}

export interface TtsResult {
  audioBase64?: string;
  mime?: string;
  mode: "live" | "simulated";
  latencyMs: number;
  provider: string;
}

export interface ExtractResult {
  values: ExtractedValue[];
  mode: "live" | "deterministic";
  latencyMs: number;
}

export async function sttRequest(file: Blob, languageCode: string, mode: "transcribe" | "codemix" = "codemix"): Promise<SttResult> {
  const t0 = performance.now();
  const fd = new FormData();
  fd.append("file", file, "note.webm");
  fd.append("language_code", languageCode);
  fd.append("mode", mode);
  try {
    const res = await fetch("/api/sarvam/stt", { method: "POST", body: fd });
    const j = (await res.json()) as Partial<SttResult> & { error?: string };
    return {
      transcript: j.transcript ?? "",
      languageCode: j.languageCode ?? languageCode,
      mode: j.mode ?? "simulated",
      latencyMs: j.latencyMs ?? Math.round(performance.now() - t0),
      provider: j.provider ?? "sarvam saaras:v4",
    };
  } catch {
    return { transcript: "", languageCode, mode: "simulated", latencyMs: Math.round(performance.now() - t0), provider: "unreachable" };
  }
}

export async function ttsRequest(text: string, languageCode: string): Promise<TtsResult> {
  const t0 = performance.now();
  try {
    const res = await fetch("/api/sarvam/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language_code: languageCode }),
    });
    const j = (await res.json()) as Partial<TtsResult> & { error?: string };
    return {
      audioBase64: j.audioBase64,
      mime: j.mime,
      mode: j.mode ?? "simulated",
      latencyMs: j.latencyMs ?? Math.round(performance.now() - t0),
      provider: j.provider ?? "sarvam bulbul",
    };
  } catch {
    return { mode: "simulated", latencyMs: Math.round(performance.now() - t0), provider: "unreachable" };
  }
}

export async function extractRequest(transcript: string): Promise<ExtractResult> {
  const t0 = performance.now();
  try {
    const res = await fetch("/api/sarvam/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript }),
    });
    const j = (await res.json()) as ExtractResult;
    return { ...j, latencyMs: j.latencyMs ?? Math.round(performance.now() - t0) };
  } catch {
    return { values: [], mode: "deterministic", latencyMs: Math.round(performance.now() - t0) };
  }
}

/** Browser speech synthesis fallback so the demo still speaks without a key. */
export function speakLocally(text: string, lang: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}
