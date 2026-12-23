import { currentWorker } from "@/lib/account";
import { allowed, tooLarge } from "@/lib/limits";
import { sarvamKey, chatJson } from "@/lib/server/sarvam";
import {
  requestSchema,
  contextFor,
  guard,
  instructions,
  interpret,
} from "@/lib/server/companion";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const worker = await currentWorker();
  if (!worker) return new Response(null, { status: 401 });
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 403 });
  if (!allowed("companion:" + worker.id, 40))
    return new Response(null, { status: 429 });
  if (tooLarge(req, 12000)) return new Response(null, { status: 413 });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const input = parsed.data,
    context = contextFor(input);
  if (!context) return new Response(null, { status: 400 });
  const respond = (data: unknown) =>
    Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
  const blocked = guard(input.text);
  if (blocked)
    return respond({ kind: "reply", message: blocked, language: "en" });
  if (!sarvamKey()) return new Response(null, { status: 503 });
  try {
    const raw = await chatJson(
      instructions,
      JSON.stringify({
        context,
        character: input.character,
        text: input.text,
        previous:
          input.previous && !guard(input.previous) ? input.previous : undefined,
      }),
      { conversation: true, maxTokens: 128, timeoutMs: 6500 },
    );
    return respond(interpret(input, raw));
  } catch {
    return new Response(null, { status: 502 });
  }
}
