import {allowed,tooLarge} from "@/lib/limits";
import { OAuth2Client } from "google-auth-library";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { startSession } from "@/lib/account";

const google = new OAuth2Client();
export async function POST(req: NextRequest) {
  const fail = () => NextResponse.redirect(new URL("/login?error=google", req.url), 303);
  if(tooLarge(req,20000))return fail();
  const form=await req.formData().catch(()=>null);
  if(!form)return fail();
  const csrf = req.cookies.get("g_csrf_token")?.value;
  const credential = form.get("credential");
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!csrf || csrf !== form.get("g_csrf_token") || typeof credential !== "string" || !audience) return fail();
  try {
    const ticket = await google.verifyIdToken({ idToken: credential, audience });
    const profile = ticket.getPayload();
    if (!profile?.sub || !profile.email_verified || !profile.email) return fail();
    await startSession(createHash("sha256").update("google:" + profile.sub).digest("hex"), (profile.name || profile.email).slice(0,80),profile.email);
    return NextResponse.redirect(new URL("/app", req.url), 303);
  } catch { return fail(); }
}
export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL("/login", req.url));
}
