import { execFile } from "node:child_process";
import { join } from "node:path";
import { currentWorker } from "@/lib/account";
import { allowed, tooLarge } from "@/lib/limits";
import { locate } from "@/lib/photo-review";

export async function POST(req: Request) {
  const url = new URL(req.url);
  if (
    process.env.NODE_ENV !== "development" ||
    !process.env.KAARYA_LOCAL_DATA ||
    process.platform !== "win32"
  )
    return new Response(null, { status: 404 });
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    req.headers.get("origin") !== url.origin
  )
    return new Response(null, { status: 403 });
  const user = await currentWorker();
  if (!user) return new Response(null, { status: 401 });
  if (!allowed("photo:" + user.id, 15))
    return new Response(null, { status: 429 });
  if (
    tooLarge(req, 3000000) ||
    req.headers.get("content-type") !== "image/jpeg"
  )
    return new Response(null, { status: 400 });
  const image = Buffer.from(await req.arrayBuffer());
  if (image[0] !== 255 || image[1] !== 216)
    return new Response(null, { status: 400 });
  try {
    const output = await new Promise<string>((resolve, reject) => {
      const child = execFile(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-File",
          join(process.cwd(), "scripts", "read-photo.ps1"),
        ],
        {
          windowsHide: true,
          timeout: 10000,
          maxBuffer: 128000,
          encoding: "utf8",
        },
        (err, out) => (err ? reject(err) : resolve(out)),
      );
      child.stdin?.on("error", reject);
      child.stdin?.end(image.toString("base64"));
    });
    return Response.json(
      { marks: locate(JSON.parse(output)) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
