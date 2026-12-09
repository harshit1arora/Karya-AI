import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { startSession } from "@/lib/account";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
 const url = new URL(req.url);
 const client = process.env.GOOGLE_CLIENT_ID;
 const secret = process.env.GOOGLE_CLIENT_SECRET;
 const callback = new URL("/api/google", url.origin).href;
 const fail = () => NextResponse.redirect(new URL("/login?error=google",url));
 if (!client || !secret || url.searchParams.has("error")) return fail();
 const code = url.searchParams.get("code");
 if (!code) {
   const state = randomBytes(32).toString("hex");
   cookies().set("google_state",state,{httpOnly:true,sameSite:"lax",secure:url.protocol==="https:",maxAge:600,path:"/api/google"});
   const dest = new URL("https://accounts.google.com/o/oauth2/v2/auth");
   dest.search = new URLSearchParams({client_id:client,redirect_uri:callback,response_type:"code",scope:"openid profile email",state}).toString();
   return NextResponse.redirect(dest);
 }
 const state = cookies().get("google_state")?.value;
 cookies().set("google_state","",{path:"/api/google",maxAge:0});
 if (!state || state!==url.searchParams.get("state")) return fail();
 try {
   const token = await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({client_id:client,client_secret:secret,code,redirect_uri:callback,grant_type:"authorization_code"}),cache:"no-store"});
   if (!token.ok) return fail();
   const {access_token}=await token.json();
   const user=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{Authorization:"Bearer "+access_token},cache:"no-store"});
   if (!user.ok) return fail();
   const profile=await user.json();
   if (!profile.sub || !profile.email_verified) return fail();
   startSession(createHash("sha256").update("google:"+profile.sub).digest("hex"),String(profile.name||profile.email).slice(0,80));
   return NextResponse.redirect(new URL("/app",url));
 } catch {return fail();}
}
