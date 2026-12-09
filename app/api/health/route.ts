import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.SARVAM_API_KEY;
  return NextResponse.json({
    liveApi: !!key,
    mode: key ? "live" : "simulated",
    sttModel: "saaras:v4",
    ttsModel: "bulbul:v3",
    note: key
      ? "Sarvam credentials detected server-side. Live API calls will be used."
      : "No SARVAM_API_KEY configured. The app runs the labelled demo pipeline: deterministic extractor + synthetic evidence.",
  });
}
