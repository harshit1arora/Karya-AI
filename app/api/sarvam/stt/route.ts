import { currentWorker } from "@/lib/account";
import { NextResponse } from "next/server";
import { MODELS, SarvamError, sarvamKey, speechToText } from "@/lib/server/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 8 * 1024 * 1024; // ~30 s of opus is far below this

/**
 * Speech-to-text: browser audio (webm/opus, mp4/aac, wav) -> Sarvam saaras:v4,
 * codemix mode. Never invents words: an empty result stays empty.
 */
export async function POST(req: Request) {
  if (!currentWorker()) return NextResponse.json({ error: "Login required" }, { status: 401 });
  const t0 = Date.now();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }
  const file = form.get("file");
  const languageCode = String(form.get("language_code") ?? "hi-IN");

  if (!sarvamKey()) {
    return NextResponse.json({
      transcript: "",
      languageCode,
      mode: "simulated",
      provider: "demo pipeline (no SARVAM_API_KEY)",
      latencyMs: Date.now() - t0,
    });
  }
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "No audio received" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Recording too long. Keep each note under 30 seconds." }, { status: 413 });
  }

  try {
    const out = await speechToText(file, languageCode);
    return NextResponse.json({
      transcript: out.transcript,
      languageCode: out.languageCode,
      languageProbability: out.languageProbability,
      mode: "live",
      provider: `sarvam ${MODELS.stt}`,
      latencyMs: Date.now() - t0,
    });
  } catch (e) {
    const status = e instanceof SarvamError ? e.status : 502;
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : "Speech-to-text failed",
        hint: status === 403 || status === 401 ? "Check SARVAM_API_KEY." : status === 429 ? "Rate limited, try again." : undefined,
        mode: "live",
        latencyMs: Date.now() - t0,
      },
      { status: status >= 400 && status < 600 ? status : 502 },
    );
  }
}
