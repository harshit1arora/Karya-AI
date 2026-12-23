import { NextResponse } from "next/server";
import { MODELS, sarvamKey } from "@/lib/server/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const key = !!sarvamKey();
  return NextResponse.json({
    liveApi: key,
    mode: key ? "live" : "simulated",
    sttModel: MODELS.stt,
    ttsModel: MODELS.tts,
    llmModel: MODELS.llm,
    companionModel: MODELS.conversation,
    translateModel: MODELS.translate,
    note: key
      ? "Sarvam credentials detected server-side. Live speech, understanding and voice are used."
      : "No SARVAM_API_KEY configured. The app runs the labelled demo pipeline.",
  });
}
