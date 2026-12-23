import { allowed, tooLarge } from "@/lib/limits";
import { currentWorker } from "@/lib/account";
import { NextResponse } from "next/server";
import {
  EXT, MODELS,
  SarvamError,
  sarvamKey,
  speechToText,
} from "@/lib/server/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const oversized=()=>NextResponse.json({error:"Recording exceeds the 3 MB size limit."},{status:413});

/**
 * Speech-to-text: browser audio (webm/opus, mp4/aac, wav) -> Sarvam saaras:v4,
 * codemix mode. Never invents words: an empty result stays empty.
 */
export async function POST(req: Request) {
  const user = await currentWorker();
  if (!user)
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  if (!allowed("sarvam/stt:" + user.id, 60))
    return new Response(null, { status: 429 });
  if (tooLarge(req, 3100000)) return oversized();
  const t0 = Date.now();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data" },
      { status: 400 },
    );
  }
  const file = form.get("file");
  const languageCode = String(form.get("language_code") ?? "hi-IN");

  if (!(file instanceof Blob) || !file.size)
    return NextResponse.json({error:"Attach a non-empty audio recording."},{status:400});
  if (file.size>3000000) return oversized();
  if (!Object.hasOwn(EXT,file.type.split(";")[0].trim()))
    return NextResponse.json({error:"Unsupported recording format. Use WebM, MP4, AAC, Ogg, WAV or MP3."},{status:415});
  if (!sarvamKey()) {
    return NextResponse.json({
      transcript: "",
      languageCode,
      mode: "simulated",
      provider: "demo pipeline (no SARVAM_API_KEY)",
      latencyMs: Date.now() - t0,
    });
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
      error: "Voice provider unavailable", mode: "live",
        latencyMs: Date.now() - t0,
      },
      { status: status >= 400 && status < 600 ? status : 502 },
    );
  }
}
