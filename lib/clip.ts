export function dataURL(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
// Convert a short recording to mono PCM for the optional offline preview recognizer.
export async function pcm(blob: Blob) {
  const ctx = new AudioContext();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const off = new OfflineAudioContext(
      1,
      Math.ceil(decoded.duration * 16000),
      16000,
    );
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const samples = (await off.startRendering()).getChannelData(0);
    return wave(samples);
  } finally {
    await ctx.close();
  }
}
export function wave(samples: Float32Array) {
  const out = new ArrayBuffer(44 + samples.length * 2),
    view = new DataView(out);
  const word = (pos: number, s: string) =>
    new Uint8Array(out, pos, s.length).set(new TextEncoder().encode(s));
  word(0, "RIFF");
  view.setUint32(4, out.byteLength - 8, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) =>
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true),
  );
  return new Blob([out], { type: "audio/wav" });
}

export function localAppVoice() {
  return process.env.NODE_ENV === "development" && ["localhost","127.0.0.1"].includes(location.hostname);
}
export function localDictation() {
  if(localAppVoice())return true;
  return [
    "http://127.0.0.1:4181",
    "http://127.0.0.1:4183",
    "http://127.0.0.1:4184",
    "http://127.0.0.1:4185",
    "http://127.0.0.1:4186",
  ].includes(location.origin);
}
export async function transcribeNote(
  blob: Blob,
  consent: boolean,
  language: string,
) {
  if (localDictation()) {
    const res = await fetch("/local-transcript", {
      method: "POST",
      body: await pcm(blob),
      signal: AbortSignal.timeout(18000),
    });
    return res.ok ? String((await res.json()).text ?? "").trim() : "";
  }
  if (!consent || process.env.NEXT_PUBLIC_DOCTOR_STT !== "sarvam") return "";
  const { sttRequest } = await import("./sarvam");
  const codes: Record<string, string> = {
    Hindi: "hi-IN",
    Tamil: "ta-IN",
    Telugu: "te-IN",
    English: "en-IN",
  };
  const result = await sttRequest(blob, codes[language] ?? "en-IN");
  return result.mode === "live" ? result.transcript.trim() : "";
}
