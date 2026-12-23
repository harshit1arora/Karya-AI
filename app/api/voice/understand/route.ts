import { allowed, tooLarge } from "@/lib/limits";
import { currentWorker } from "@/lib/account";
import { NextResponse } from "next/server";
import { understand } from "@/lib/server/understand";
import { getStep } from "@/lib/taskpack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** One voice turn: transcript -> grounded values + intent + escalation. */
export async function POST(req: Request) {
  const user=await currentWorker();
  if (!user) return NextResponse.json({ error: "Login required" }, { status: 401 });
  if (!allowed("voice/understand:"+user.id,60))return new Response(null,{status:429});
  if (tooLarge(req,24000))return new Response(null,{status:413});
  const t0 = Date.now();
  let body: { transcript?: string; lang?: string; stepId?: string; pending?: Array<{ fieldId: string; value: string | number; unit?: string }>; missing?: string[] };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Expected JSON body" }, { status: 400 });
  }
  const transcript = typeof body?.transcript === "string" ? body.transcript.trim().slice(0,2500) : "";
  if (!transcript) return NextResponse.json({ error: "Empty transcript" }, { status: 400 });
  const stepId = getStep(String(body.stepId ?? "")) ? String(body.stepId) : "S1";
  const pending = Array.isArray(body.pending) ? body.pending.filter(x=>x && typeof x.fieldId==="string" && ["number","string"].includes(typeof x.value)).slice(0, 10) : [];
  const missing = Array.isArray(body.missing) ? body.missing.slice(0, 10).map((m) => String(m).slice(0, 80)) : [];
  const result = await understand({ transcript, lang: String(body.lang ?? "hi-IN"), stepId, pending, missing });
  return NextResponse.json({ ...result, latencyMs: Date.now() - t0 }, { headers: { "Cache-Control": "no-store" } });
}
