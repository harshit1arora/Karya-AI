import { allowed, tooLarge } from "@/lib/limits";

import { get, put } from "../../../lib/storage";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { NextResponse } from "next/server";

import { startSession } from "@/lib/account";

const derive = promisify(scrypt);
export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return new Response(null, { status: 403 });
  if (tooLarge(req, 16000)) return new Response(null, { status: 413 });
  if ((process.env.KARYA_SESSION_SECRET?.length ?? 0) < 32)
    return new Response("Sign-in configuration unavailable", { status: 503 });
  const data = await req.formData().catch(() => null);
  if (!data) return new Response(null, { status: 400 });
  const redirect = (path: string) =>
    NextResponse.redirect(new URL(path, req.url), 303);
  if (data.get("mode") === "guest") {
    // Only trust platform-supplied network identity on Vercel. For direct
    // development requests use a browser bucket and cap aggregate creation.
    const ip=process.env.VERCEL==="1" ? req.headers.get("x-real-ip") : null;
    const token=req.headers.get("cookie")?.match(/(?:^|;\s*)guest_limit=([a-f0-9]{32})(?:;|$)/)?.[1] ?? randomBytes(16).toString("hex");
    const bucket=createHash("sha256").update(ip || token).digest("hex");
    if (!allowed("guest:"+bucket,30) || (!ip && !allowed("guest:unproxied",300)))
      return new Response(null,{status:429});
    function guestRedirect(path:string) {
      const response=redirect(path);
      if (!ip) response.cookies.set("guest_limit",token,{httpOnly:true,sameSite:"lax",maxAge:3600,path:"/api/account"});
      return response;
    }
    // One-tap demo access: a private, random workspace with a ready profile.
    try {
      const id = randomBytes(32).toString("hex");
      if (data.get("start") === "setup") {
        await startSession(id, "Guest worker");
        return guestRedirect("/setup");
      }
      await put(
        "profiles/" + id + ".json",
        JSON.stringify({
          profession: "Maintenance technician", ageBand:"Prefer not to say", character:"Mira",voice:"Zira",
          language: "Hindi",
          input: "Speak a note",
          guidance: "Guide me step by step",
          displayName: "Guest worker",
        }),
        { access: "private", addRandomSuffix: false, allowOverwrite: true },
      );
      await startSession(id, "Guest worker");
      return guestRedirect("/app/copilot");
    } catch {
      return redirect("/login?error=service");
    }
  }
  const signup = data.get("mode") === "signup";
  const email = String(data.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(data.get("password") || "");
  const name = String(data.get("name") || "").trim();
  const prefix = "/login?mode=" + (signup ? "signup" : "login") + "&error=";
  if (
    !/^\S+@\S+\.\S+$/.test(email) ||
    email.length > 254 ||
    !password ||
    password.length > 256 ||
    (signup && (!name || name.length > 80 || password.length < 10))
  )
    return redirect(prefix + "fields");
  const id = createHash("sha256").update(email).digest("hex");
  if (!allowed("account:" + id, 10)) return new Response(null, { status: 429 });
  const path = "accounts/" + id + ".json";
  let error = "";
  try {
    const result = await get(path, { access: "private", useCache: false });
    if (signup) {
      if (result) error = "exists";
      else {
        const salt = randomBytes(16).toString("hex");
        const hash = ((await derive(password, salt, 64)) as Buffer).toString(
          "hex",
        );
        try {
          await put(path, JSON.stringify({ name, salt, hash }), {
            access: "private",
            addRandomSuffix: false,
            allowOverwrite: false,
          });
        } catch (err) {
          // A concurrent create may have won since the original lookup.
          if (await get(path,{access:"private",useCache:false})) return redirect(prefix+"exists");
          throw err;
        }
        await startSession(id, name);
      }
    } else {
      const record = result?.stream
        ? await new Response(result.stream).json()
        : null;
      const hash = (await derive(password, record?.salt || id, 64)) as Buffer;
      if (record && timingSafeEqual(hash, Buffer.from(record.hash, "hex")))
        await startSession(id, record.name);
      else error = "credentials";
    }
  } catch {
    error = "service";
  }
  if (error) return redirect(prefix + error);
  return redirect("/app");
}
