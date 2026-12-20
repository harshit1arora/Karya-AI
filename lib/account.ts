import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const lifetime = 60 * 60 * 24 * 7;
type Session = { id: string; name: string; verifiedEmail?: string; accountEmail?: string; expires: number };
function sign(value: string) {
  // A dedicated session secret; falls back to the Blob token for older deployments.
  const secret = process.env.KARYA_SESSION_SECRET || process.env.BLOB_READ_WRITE_TOKEN;
  if (!secret) throw new Error("Account storage is unavailable");
  return createHmac("sha256", secret).update("karya-session-v1/" + value).digest("hex");
}
export function startSession(id: string, name: string, verifiedEmail?:string, accountEmail?: string) {
  const payload = Buffer.from(JSON.stringify({ id, name, verifiedEmail, accountEmail, expires: Date.now() + lifetime * 1000 })).toString("base64url");
  cookies().set("worker_space", id, { sameSite: "lax", path: "/", maxAge: lifetime });
  cookies().set("worker_session", payload + "." + sign(payload), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: lifetime });
}
export function currentWorker(): Session | null {
  const token = cookies().get("worker_session")?.value;
  if (!token) return null;
  const [payload, mac] = token.split(".");
  try {
    if (!mac || !/^[a-f0-9]{64}$/.test(mac) || !timingSafeEqual(Buffer.from(mac,"hex"),Buffer.from(sign(payload),"hex"))) return null;
    const account: Session = JSON.parse(Buffer.from(payload,"base64url").toString());
    return account.expires > Date.now() ? account : null;
  } catch {
    return null;
  }
}
