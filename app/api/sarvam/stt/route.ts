import { currentWorker } from "@/lib/account";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-side Sarvam speech-to-text proxy.
 * Contract: POST https://api.sarvam.ai/speech-to-text (multipart/form-data),
 * model saaras:v4, mode transcribe | translate | verbatim | translit | codemix.
 * REST accepts up to 30 s of audio; longer audio must use the batch API.
 *
 * With no SARVAM_API_KEY the route reports `mode: "simulated"` and returns an
 * empty transcript. It never invents words the worker did not say.
 */
export async function POST(req: Request) {
  if (!currentWorker()) return NextResponse.json({error: "Login required"}, {status: 401});
  const t0 = Date.now();
  const key = process.env.SARVAM_API_KEY;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const file = form.get("file");
  const languageCode = String(form.get("language_code") ?? "hi-IN");
  const mode = String(form.get("mode") ?? "codemix");

  if (!key) {
    return NextResponse.json({
      transcript: "",
      languageCode,
      mode: "simulated",
      provider: "demo pipeline (no SARVAM_API_KEY)",
      latencyMs: Date.now() - t0,
      note: "Add SARVAM_API_KEY to .env.local to transcribe real audio.",
    });
  }

  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "No audio file supplied" }, { status: 400 });
  }

  const upstream = new FormData();
  upstream.append("file", file, "note.webm");
  upstream.append("model", "saaras:v4");
  upstream.append("mode", mode);
  if (languageCode && languageCode !== "unknown") upstream.append("language_code", languageCode);

  try {
    const res = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: upstream,
    });
    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return NextResponse.json(
        {
          error: "Sarvam STT failed",
          status: res.status,
          detail: json,
          hint:
            res.status === 403
              ? "Check the API key on dashboard.sarvam.ai."
              : res.status === 402
                ? "The Sarvam account has no credits."
                : "See the provider message in detail.",
        },
        { status: res.status },
      );
    }
    return NextResponse.json({
      transcript: String(json.transcript ?? ""),
      languageCode: String(json.language_code ?? languageCode),
      languageProbability: json.language_probability,
      mode: "live",
      provider: "sarvam saaras:v4",
      latencyMs: Date.now() - t0,
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Could not reach Sarvam", detail: String(e), mode: "simulated", latencyMs: Date.now() - t0 },
      { status: 502 },
    );
  }
}
