import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const lifetime = 60 * 60 * 24 * 7;
type Session = {
  id: string;
  name: string;
  verifiedEmail?: string;
  expires: number;
};
function sign(value: string) {
  const secret = process.env.KARYA_SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("Account storage is unavailable");
  return createHmac("sha256", secret)
    .update("karya-session-v1/" + value)
    .digest("hex");
}
export async function startSession(
  id: string,
  name: string,
  verifiedEmail?: string,
) {
  const payload = Buffer.from(
    JSON.stringify({
      id,
      name,
      verifiedEmail,
      expires: Date.now() + lifetime * 1000,
    }),
  ).toString("base64url");
  (await cookies()).set("worker_space", id, {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: lifetime,
  });
  (await cookies()).set("worker_session", payload + "." + sign(payload), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: lifetime,
  });
}
export async function currentWorker(): Promise<Session | null> {
  const token = (await cookies()).get("worker_session")?.value;
  if (!token || (process.env.KARYA_SESSION_SECRET?.length ?? 0) < 32)
    return null;
  const [payload, mac, extra] = token.split(".");
  if (extra !== undefined) return null;
  if (
    !mac ||
    !/^[a-f0-9]{64}$/.test(mac) ||
    !timingSafeEqual(Buffer.from(mac, "hex"), Buffer.from(sign(payload), "hex"))
  )
    return null;
  const account: Session = JSON.parse(
    Buffer.from(payload, "base64url").toString(),
  );
  return account.expires > Date.now() ? account : null;
}
