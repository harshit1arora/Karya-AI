import { isRegional, type Regional } from "../regional";
import { sttRequest, ttsRequest } from "../sarvam";
import type { Language } from "../liveVoice";
import { wave, dataURL } from "../clip";
import { speechShapes } from "../articulation";

export function speakerFor(character: string, voice: string) {
  if (character === "Arin")
    return voice === "David" ? "ratan" : voice === "Mark" ? "shubh" : "mani";
  return voice === "David" ? "ishita" : voice === "Mark" ? "neha" : "priya";
}

export async function recognize(
  blob: Blob,
  language: Language | Regional,
  previous: Language | Regional,
  cloud: boolean,
  signal: AbortSignal,
) {
  if (cloud) {
    const hint =
      language === "en" ? "en-IN" : language === "hi" ? "hi-IN" : "unknown";
    const result = await sttRequest(blob, hint, "codemix", signal);
    signal.throwIfAborted();
    if (result.mode !== "live") throw Error("Voice unavailable");
    return {
      text: result.transcript,
      language: result.languageCode.split("-")[0],
    };
  }
  const r = await fetch("/local-transcript", {
    method: "POST",
    headers: {
      "X-Language":
        language === "auto" && isRegional(previous)
          ? "auto-" + previous
          : language === "auto" && ["hi", "mix"].includes(previous)
            ? "auto-hi"
            : language === "mix"
              ? "hi"
              : language,
    },
    body: blob,
    signal,
  });
  if (!r.ok) throw Error("Voice unavailable");
  return (await r.json()) as {
    text: string;
    language: string;
    checkNumber?: boolean;
  };
}

export async function voiceReply(
  text: string,
  lang: Language,
  character: string,
  voice: string,
  signal: AbortSignal,
) {
  const result = await ttsRequest(
    text,
    lang === "en" ? "en-IN" : "hi-IN",
    speakerFor(character, voice),
    signal,
  );
  signal.throwIfAborted();
  if (result.mode !== "live" || !result.audioBase64)
    throw Error("Voice unavailable");
  return (
    "data:" + (result.mime || "audio/mpeg") + ";base64," + result.audioBase64
  );
}

// Decode the provider's compressed audio offline for the same 25 ms mouth tracks as local voices.
export async function mouthTrack(url: string) {
  const encoded = url.slice(url.indexOf(",") + 1);
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const samples = (await ctx.decodeAudioData(bytes.buffer)).getChannelData(0);
  const frames: number[][] = [];
  for (let i = 0; i < samples.length; i += 400) {
    let energy = 0;
    for (let j = i; j < Math.min(samples.length, i + 400); j++)
      energy += samples[j] ** 2;
    frames.push([Math.min(1, Math.sqrt(energy / 400) * 8)]);
  }
  const wav = await dataURL(wave(samples));
  return speechShapes(wav.split(",")[1], frames);
}

export const consentText =
  "Use Sarvam for both companions in this tab, including after refresh? Microphone turns, typed messages, the preceding prompt and spoken replies including report readbacks go to Sarvam. Use fictional practice data only.";
import type { TurnResponse } from "../server/companion";
export async function understandCompanion(
  character: string,
  text: string,
  task: string,
  step: number,
  index: number,
  previous: string,
  signal: AbortSignal,
): Promise<TurnResponse> {
  const res = await fetch("/api/voice/companion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      character,
      text,
      task,
      step,
      index,
      previous: previous.slice(0, 300),
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
  });
  if (!res.ok) throw Error("Sarvam understanding unavailable");
  const data = await res.json();
  signal.throwIfAborted();
  if (
    (data?.kind === "answer" && typeof data.value === "string") ||
    (data?.kind === "reply" && typeof data.message === "string")
  )
    return data;
  throw Error("Invalid turn");
}
