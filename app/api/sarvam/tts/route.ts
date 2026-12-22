import { allowed, tooLarge } from "@/lib/limits";
import { currentWorker } from "@/lib/account";
import { NextResponse } from "next/server";
import {
  MODELS,
  SUPPORTED_LANGS,
  SarvamError,
  sarvamKey,
  textToSpeech,
  translate,
} from "@/lib/server/sarvam";
import { speakable } from "@/lib/voice/phrases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Text-to-speech with optional translation.
 * Body: { text, language_code, source_language_code? }
 * When the copilot's reply is written in English/Hindi but the worker chose
 * another language, the text is translated with Sarvam first, then spoken by
 * bulbul:v3. The translated text is returned so the screen shows what was said.
 */
export async function POST(req: Request) {
  const user = await currentWorker();
  if (!user)
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  if (!allowed("speech:" + user.id, 60))
    return new Response(null, { status: 429 });
  if (tooLarge(req, 24000)) return new Response(null, { status: 413 });
  const t0 = Date.now();
  let body: {
    text?: string;
    language_code?: string;
    source_language_code?: string;
    speaker?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Expected JSON body" }, { status: 400 });
  }

  if (
    typeof body?.text !== "string" ||
    body.text.length > 2500 ||
    typeof (body.language_code ?? "") !== "string" ||
    typeof (body.speaker ?? "") !== "string"
  )
    return new Response(null, { status: 400 });
  const original = (body.text ?? "").trim().slice(0, 2000);
  const lang = (SUPPORTED_LANGS as readonly string[]).includes(
    body.language_code ?? "",
  )
    ? body.language_code!
    : "hi-IN";
  const source = (SUPPORTED_LANGS as readonly string[]).includes(
    body.source_language_code ?? "",
  )
    ? body.source_language_code!
    : lang;
  if (!original)
    return NextResponse.json({ error: "Empty text" }, { status: 400 });

  if (!sarvamKey()) {
    return NextResponse.json({
      text: original,
      mode: "simulated",
      provider: "device speech synthesis",
      latencyMs: Date.now() - t0,
    });
  }

  try {
    let text = original;
    let translateMs = 0;
    if (source !== lang) {
      const t1 = Date.now();
      text = await translate(original, source, lang).catch(() => original);
      translateMs = Date.now() - t1;
    }
    const audioBase64 = await textToSpeech(
      speakable(text, lang),
      lang,
      body.speaker,
    );
    return NextResponse.json({
      text,
      audioBase64,
      mime: "audio/mpeg",
      mode: "live",
      provider: `sarvam ${MODELS.tts}${source !== lang ? ` + ${MODELS.translate}` : ""}`,
      translateMs,
      latencyMs: Date.now() - t0,
    });
  } catch (e) {
    const status = e instanceof SarvamError ? e.status : 502;
    return NextResponse.json(
      {
      error: "Voice provider unavailable", mode: "live",
        latencyMs: Date.now() - t0,
      },
      { status: status >= 400 && status < 600 ? status : 502 },
    );
  }
}
