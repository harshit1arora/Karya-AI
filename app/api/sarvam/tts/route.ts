import { currentWorker } from "@/lib/account";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-side Sarvam text-to-speech proxy.
 * Contract: POST https://api.sarvam.ai/text-to-speech (JSON), model bulbul:v3,
 * text 1-2500 chars, returns { request_id, audios: [base64, ...] }.
 *
 * Without a key the route returns `mode: "simulated"`; the browser then falls
 * back to the device's own speech synthesis, and the UI says so.
 */
export async function POST(req: Request) {
  if (!currentWorker()) return NextResponse.json({error: "Login required"}, {status: 401});
  const t0 = Date.now();
  const key = process.env.SARVAM_API_KEY;

  let body: { text?: string; language_code?: string; speaker?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Expected JSON body" }, { status: 400 });
  }

  const text = (body.text ?? "").slice(0, 2500);
  const languageCode = body.language_code ?? "hi-IN";

  if (!text.trim()) {
    return NextResponse.json({ error: "Empty text" }, { status: 400 });
  }

  if (!key) {
    return NextResponse.json({
      mode: "simulated",
      provider: "device speech synthesis (no SARVAM_API_KEY)",
      latencyMs: Date.now() - t0,
      note: "Add SARVAM_API_KEY to .env.local for bulbul voices.",
    });
  }

  try {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": key,
      },
      body: JSON.stringify({
        text,
        language_code: languageCode,
        model: "bulbul:v3",
        ...(body.speaker ? { speaker: body.speaker } : {}),
        output_audio_codec: "wav",
        enable_preprocessing: true,
      }),
    });
    const json = (await res.json()) as { audios?: string[]; error?: unknown };
    if (!res.ok) {
      return NextResponse.json(
        { error: "Sarvam TTS failed", status: res.status, detail: json },
        { status: res.status },
      );
    }
    return NextResponse.json({
      audioBase64: (json.audios ?? []).join(""),
      mime: "audio/wav",
      mode: "live",
      provider: "sarvam bulbul:v3",
      latencyMs: Date.now() - t0,
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Could not reach Sarvam", detail: String(e), mode: "simulated", latencyMs: Date.now() - t0 },
      { status: 502 },
    );
  }
}
