"use client";

import type { ExtractedValue } from "@/lib/types";
import type { VoiceIntent } from "./phrases";

// ---------------------------------------------------------------------------
// Browser voice engine.
//  - MicRecorder: one microphone stream per conversation, adaptive-noise-floor
//    voice activity detection, auto-stop after the worker stops talking.
//  - VoicePlayer: a single audio element that can be interrupted (barge-in).
//  - Thin wrappers for the server routes, with timeouts.
// ---------------------------------------------------------------------------

export interface RecordResult {
  blob: Blob;
  mime: string;
  durationMs: number;
  speechMs: number;
  noSpeech: boolean;
  cancelled: boolean;
}

export type MicErrorKind = "denied" | "no-device" | "insecure" | "unsupported" | "busy";

export class MicError extends Error {
  constructor(public kind: MicErrorKind, message: string) {
    super(message);
  }
}

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/aac"];
  return options.find((m) => {
    try {
      return MediaRecorder.isTypeSupported(m);
    } catch {
      return false;
    }
  }) ?? "";
}

export class MicRecorder {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private recorder: MediaRecorder | null = null;
  private stopFn: ((reason: "manual" | "cancel") => void) | null = null;
  /** Ambient noise RMS, learned between turns. */
  private floor = 0.008;

  get isOpen() {
    return !!this.stream && this.stream.getAudioTracks().some((t) => t.readyState === "live");
  }

  async open(): Promise<void> {
    if (this.isOpen) {
      await this.ctx?.resume().catch(() => undefined);
      return;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      throw new MicError("insecure", "The microphone needs a secure (https) page.");
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new MicError("unsupported", "This browser cannot record audio.");
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") throw new MicError("denied", "Microphone permission was blocked.");
      if (name === "NotFoundError" || name === "OverconstrainedError") throw new MicError("no-device", "No microphone was found.");
      if (name === "NotReadableError") throw new MicError("busy", "Another app is using the microphone.");
      throw new MicError("unsupported", "The microphone could not be started.");
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    await this.ctx.resume().catch(() => undefined);
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.2;
    source.connect(this.analyser);
  }

  private rms(buf: Float32Array): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / buf.length);
  }

  /**
   * Record one utterance. Resolves when the worker has spoken and then been
   * quiet for `silenceMs`, when `maxMs` is reached, when nothing is said for
   * `noSpeechMs`, or when stop()/cancel() is called.
   */
  record(opts: { onLevel?: (level: number) => void; silenceMs?: number; maxMs?: number; noSpeechMs?: number } = {}): Promise<RecordResult> {
    const silenceMs = opts.silenceMs ?? 1300;
    const maxMs = opts.maxMs ?? 28000;
    const noSpeechMs = opts.noSpeechMs ?? 9000;
    if (!this.stream || !this.analyser) return Promise.reject(new MicError("unsupported", "Microphone not open"));

    const mime = pickMime();
    const rec = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
    this.recorder = rec;
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };

    const buf = new Float32Array(this.analyser.fftSize) as Float32Array;
    const started = performance.now();
    let speechStarted = false;
    let speechMs = 0;
    let lastVoice = started;
    let lastTick = started;
    let calib: number[] = [];

    return new Promise<RecordResult>((resolve) => {
      let finished = false;
      let reason: "vad" | "manual" | "cancel" | "max" | "nospeech" = "vad";
      const finish = (r: typeof reason) => {
        if (finished) return;
        finished = true;
        reason = r;
        clearInterval(timer);
        this.stopFn = null;
        if (rec.state !== "inactive") rec.stop();
        else done();
      };
      const done = () => {
        const type = (rec.mimeType || mime || "audio/webm").split(";")[0];
        resolve({
          blob: new Blob(chunks, { type }),
          mime: type,
          durationMs: Math.round(performance.now() - started),
          speechMs: Math.round(speechMs),
          noSpeech: !speechStarted || speechMs < 220,
          cancelled: reason === "cancel",
        });
        this.recorder = null;
      };
      rec.onstop = done;
      this.stopFn = (r) => finish(r);

      const timer = setInterval(() => {
        const now = performance.now();
        const dt = now - lastTick;
        lastTick = now;
        const level = this.rms(buf);
        const elapsed = now - started;

        // learn the room noise during the first 300 ms, and slowly afterwards while silent
        if (elapsed < 300) calib.push(level);
        else if (calib.length) {
          const sorted = [...calib].sort((a, b) => a - b);
          this.floor = Math.max(0.004, Math.min(0.05, sorted[Math.floor(sorted.length / 2)]));
          calib = [];
        }
        const threshold = Math.max(this.floor * 2.6, 0.016);
        const voiced = elapsed > 120 && level > threshold;
        if (voiced) {
          speechMs += dt;
          lastVoice = now;
          if (speechMs > 160) speechStarted = true;
        } else if (!speechStarted && elapsed > 300) {
          this.floor = this.floor * 0.97 + level * 0.03;
        }
        opts.onLevel?.(Math.min(1, level / Math.max(threshold * 3, 0.06)));

        if (speechStarted && now - lastVoice > silenceMs) finish("vad");
        else if (elapsed > maxMs) finish("max");
        else if (!speechStarted && elapsed > noSpeechMs) finish("nospeech");
      }, 50);

      rec.start(250);
    });
  }

  /** Stop now and keep what was recorded. */
  stop() {
    this.stopFn?.("manual");
  }

  /** Stop now and discard. */
  cancel() {
    this.stopFn?.("cancel");
  }

  close() {
    this.cancel();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.analyser = null;
  }
}

// ---- playback -------------------------------------------------------------

/** A valid 50 ms silent WAV, generated so no external file is needed. */
function silentWav(): string {
  const rate = 8000;
  const samples = 400;
  const buf = new ArrayBuffer(44 + samples * 2);
  const v = new DataView(buf);
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples * 2, true);
  let bin = "";
  new Uint8Array(buf).forEach((b) => (bin += String.fromCharCode(b)));
  return "data:audio/wav;base64," + btoa(bin);
}

export class VoicePlayer {
  private audio: HTMLAudioElement | null = null;
  private resolveCurrent: ((r: "ended" | "stopped" | "error") => void) | null = null;
  private unlocked = false;

  private el(): HTMLAudioElement {
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = "auto";
    }
    return this.audio;
  }

  /** Call inside a user gesture so later replies can play automatically (iOS/Safari). */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    const a = this.el();
    a.src = silentWav();
    a.play().catch(() => undefined);
  }

  get playing() {
    return !!this.resolveCurrent;
  }

  play(src: string): Promise<"ended" | "stopped" | "error"> {
    this.stop();
    const a = this.el();
    return new Promise((resolve) => {
      let settled = false;
      const settle = (r: "ended" | "stopped" | "error") => {
        if (settled) return;
        settled = true;
        a.onended = null;
        a.onerror = null;
        this.resolveCurrent = null;
        clearTimeout(guard);
        resolve(r);
      };
      this.resolveCurrent = settle;
      // safety net: never wait more than 45 s for one reply
      const guard = setTimeout(() => settle("ended"), 45000);
      a.onended = () => settle("ended");
      a.onerror = () => settle("error");
      a.src = src;
      a.currentTime = 0;
      a.play().catch(() => settle("error"));
    });
  }

  stop() {
    if (this.audio && !this.audio.paused) this.audio.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    this.resolveCurrent?.("stopped");
  }
}

/** Device speech synthesis as the last fallback; resolves when finished. */
export function speakWithDevice(text: string, lang: string): Promise<boolean> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = 1;
      u.onend = () => resolve(true);
      u.onerror = () => resolve(false);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      setTimeout(() => resolve(true), Math.min(30000, 1500 + text.length * 80));
    } catch {
      resolve(false);
    }
  });
}

// ---- server calls -----------------------------------------------------------

async function withTimeout<T>(p: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await p(ctrl.signal);
  } finally {
    clearTimeout(t);
  }
}

export interface TranscribeOut {
  transcript: string;
  languageCode?: string;
  latencyMs: number;
  error?: string;
  live: boolean;
}

export async function transcribe(blob: Blob, lang: string): Promise<TranscribeOut> {
  const t0 = performance.now();
  const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : blob.type.includes("aac") ? "aac" : "webm";
  const fd = new FormData();
  fd.append("file", blob, `note.${ext}`);
  fd.append("language_code", lang);
  try {
    const res = await withTimeout((signal) => fetch("/api/sarvam/stt", { method: "POST", body: fd, signal }), 25000);
    const j = (await res.json().catch(() => ({}))) as { transcript?: string; languageCode?: string; error?: string; mode?: string };
    return {
      transcript: (j.transcript ?? "").trim(),
      languageCode: j.languageCode,
      latencyMs: Math.round(performance.now() - t0),
      error: res.ok ? undefined : j.error ?? `Speech service error (${res.status})`,
      live: j.mode === "live",
    };
  } catch {
    return { transcript: "", latencyMs: Math.round(performance.now() - t0), error: "Speech service did not respond. Check the connection.", live: false };
  }
}

export interface UnderstandOut {
  intent: VoiceIntent;
  values: ExtractedValue[];
  answer?: string;
  escalation: { phrase: string; qualification: string; reason: string } | null;
  engine: string;
  disagreements: string[];
  llmMs: number | null;
  latencyMs: number;
}

export async function understandTurn(body: {
  transcript: string;
  lang: string;
  stepId: string;
  pending: Array<{ fieldId: string; value: string | number; unit?: string }>;
  missing: string[];
}): Promise<UnderstandOut | null> {
  const t0 = performance.now();
  try {
    const res = await withTimeout(
      (signal) =>
        fetch("/api/voice/understand", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        }),
      12000,
    );
    if (!res.ok) return null;
    const j = (await res.json()) as UnderstandOut;
    return { ...j, latencyMs: Math.round(performance.now() - t0) };
  } catch {
    return null;
  }
}

export interface SpeechOut {
  text: string;
  src?: string;
  latencyMs: number;
}

const speechCache = new Map<string, Promise<SpeechOut>>();

/** Fetch (and cache) the spoken version of a reply in the worker's language. */
export function synthesize(text: string, lang: string, sourceLang: string): Promise<SpeechOut> {
  const key = `${lang}|${sourceLang}|${text}`;
  const cached = speechCache.get(key);
  if (cached) return cached;
  const t0 = performance.now();
  const p = withTimeout(
    (signal) =>
      fetch("/api/sarvam/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language_code: lang, source_language_code: sourceLang }),
        signal,
      }),
    20000,
  )
    .then(async (res) => {
      const j = (await res.json().catch(() => ({}))) as { text?: string; audioBase64?: string; mime?: string };
      if (!res.ok || !j.audioBase64) {
        speechCache.delete(key);
        return { text: j.text ?? text, latencyMs: Math.round(performance.now() - t0) };
      }
      return { text: j.text ?? text, src: `data:${j.mime ?? "audio/mpeg"};base64,${j.audioBase64}`, latencyMs: Math.round(performance.now() - t0) };
    })
    .catch(() => {
      speechCache.delete(key);
      return { text, latencyMs: Math.round(performance.now() - t0) };
    });
  if (speechCache.size > 60) speechCache.delete(speechCache.keys().next().value as string);
  speechCache.set(key, p);
  return p;
}
