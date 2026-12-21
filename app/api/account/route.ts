
import { get, put } from "@vercel/blob";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { NextResponse } from "next/server";

import { startSession } from "@/lib/account";

const derive = promisify(scrypt);
export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin) return new Response(null,{status:403});
  const data = await req.formData();
  const redirect = (path: string) => NextResponse.redirect(new URL(path,req.url),303);
  if (data.get("mode") === "guest") {
    // One-tap demo access: a private, random workspace with a ready profile.
    try {
      const id = randomBytes(32).toString("hex");
      await put("profiles/" + id + ".json", JSON.stringify({ profession: "Maintenance technician", language: "Hindi", input: "Speak a note", guidance: "Guide me step by step", displayName: "Guest worker" }), { access: "private", addRandomSuffix: false, allowOverwrite: true });
      startSession(id, "Guest worker");
      return redirect("/app/copilot");
    } catch {
      return redirect("/login?error=service");
    }
  }
  const signup = data.get("mode") === "signup";
  const email = String(data.get("email") || "").trim().toLowerCase();
  const password = String(data.get("password") || "");
  const name = String(data.get("name") || "").trim();
  const prefix = "/login?mode=" + (signup ? "signup" : "login") + "&error=";
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254 || !password || password.length > 256 || (signup && (!name || name.length > 80 || password.length < 10))) return redirect(prefix + "fields");
  const id = createHash("sha256").update(email).digest("hex");
  const path = "accounts/" + id + ".json";
  let error = "";
  try {
    const result = await get(path, { access: "private", useCache: false });
    if (signup) {
      if (result) error = "exists";
      else {
        const salt = randomBytes(16).toString("hex");
        const hash = (await derive(password, salt, 64) as Buffer).toString("hex");
        await put(path, JSON.stringify({ name, salt, hash }), { access: "private", addRandomSuffix: false, allowOverwrite: false });
        startSession(id, name, undefined, email);
      }
    } else {
      const record = result?.stream ? await new Response(result.stream).json() : null;
      const hash = await derive(password, record?.salt || id, 64) as Buffer;
      if (record && timingSafeEqual(hash, Buffer.from(record.hash,"hex"))) startSession(id,record.name,undefined,email);
      else error = "credentials";
    }
  } catch { error = "service"; }
  if (error) return redirect(prefix + error);
  return redirect("/app");
}
