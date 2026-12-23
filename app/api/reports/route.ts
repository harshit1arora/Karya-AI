import {
  clinicalCorrectionIssue,
  blocker,
  parseReport,
  submission,
} from "@/lib/report-policy";
import { allowed, tooLarge } from "@/lib/limits";
import { get, list, put } from "../../../lib/storage";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { currentWorker } from "@/lib/account";
import { canReview } from "@/lib/report-access";
import { getPack } from "@/lib/taskpack";
import type { Task } from "@/lib/types";
export const dynamic = "force-dynamic";
type RecordData = {
  owner: string;
  worker: string;
  version: string;
  task: Task;
};
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const validId = (v: unknown) =>
  typeof v === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
async function read(path: string) {
  const r = await get(path, { access: "private", useCache: false });
  if (!r?.stream) return null;
  // compressed responses carry a weak ETag (W/"…"); conditional writes need the strong one
  return {
    record: (await new Response(r.stream).json()) as RecordData,
    etag: r.blob.etag.replace(/^W\//, ""),
  };
}
export async function GET(req: Request) {
  const user = await currentWorker();
  if (!user) return json({}, 401);
  if (process.env.NEXT_PUBLIC_BACKEND_URL) return json({error:"Reports now live in the connected backend."},410);
  if (req.headers.get("x-workspace") !== user.id)
    return json({ error: "Account changed. Reload this page." }, 403);
  const queue = new URL(req.url).searchParams.get("queue") === "1";
  if (queue && !(await canReview(user))) return json({}, 403);
  const cursor = new URL(req.url).searchParams.get("cursor") || undefined;
  const page = await list({
    prefix: queue ? "reports/" : "reports/" + user.id + "/",
    cursor,
    limit: 1,
  });
  const b = page.blobs[0];
  const next = page.hasMore ? page.cursor : null;
  if (
    !b ||
    (b.etag && b.etag === req.headers.get("if-none-match")) ||
    (queue && b.pathname.startsWith("reports/" + user.id + "/"))
  )
    return json({ next });
  const row = await read(b.pathname);
  if (
    !row ||
    (!queue && row.record.owner !== user.id) ||
    !parseReport(row.record.task)
  )
    return json({ next, invalid: true });
  return json({ next, etag: row.etag, record: row.record });
}
export async function POST(req: Request) {
  const user = await currentWorker();
  if (!user) return json({}, 401);
  if (process.env.NEXT_PUBLIC_BACKEND_URL) return json({error:"Reports now live in the connected backend."},410);
  if (req.headers.get("x-workspace") !== user.id)
    return json({ error: "Account changed. Reload this page." }, 403);
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return json({}, 403);
  if (tooLarge(req, 3900000)) return json({}, 413);
  if (!allowed("report:" + user.id, 30)) return json({}, 429);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({}, 400);
  const submit = body.action === "submit";
  const owner = submit ? user.id : body.owner;
  if (!validId(owner) || !validId(body.id)) return json({}, 400);
  if (!submit && (owner === user.id || !(await canReview(user))))
    return json({}, 403);
  const path = "reports/" + owner + "/" + body.id + ".json";
  const old = await read(path);
  if ((old?.record.version ?? null) !== (body.version ?? null))
    return json(
      { error: "This report changed. Refresh before trying again." },
      409,
    );
  let task: Task;
  if (submit) {
    const incoming = parseReport(body.task);
    if (!incoming || incoming.id !== body.id)
      return json({ error: "Invalid report or task pack." }, 400);
    if (old && old.record.task.packId !== incoming.packId) return json({}, 409);
    const problem = blocker(incoming);
    if (problem) return json({ error: problem }, 422);
    if (old && !old.record.task.changeRequest)
      return json({ error: "Report already submitted." }, 409);
    if (old) {
      const issue = clinicalCorrectionIssue(old.record.task, incoming);
      if (issue) return json({ error: issue }, 422);
    }
    task = submission(incoming, old?.record.task);
  } else {
    if (
      !old ||
      !parseReport(old.record.task) ||
      old.record.task.state !== "Expert Review"
    )
      return json({}, 409);
    task = old.record.task;
    const note = String(body.note || "")
      .trim()
      .slice(0, 2000);
    if (body.action === "approve") {
      const issue = blocker(task);
      if (issue) return json({ error: issue }, 422);
      if (task.escalations.some((e) => e.status === "open") && !note)
        return json(
          { error: "Add a reviewer response to open questions." },
          422,
        );
      task = {
        ...task,
        escalations: task.escalations.map((e) =>
          e.status === "open"
            ? {
                ...e,
                status: "answered",
                reviewedBy: user.name,
                reviewedAt: new Date().toISOString(),
                reviewerRemarks: note,
              }
            : e,
        ),
      };
      task = {
        ...task,
        state: "Reviewed",
        reviewer: {
          name: user.name,
          remarks: note,
          signedAt: new Date().toISOString(),
        },
      };
    } else if (
      body.action === "return" &&
      note &&
      getPack(task.packId).steps.some(
        (s) =>
          s.id === body.stepId &&
          (getPack(task.packId).taskType !== "clinical-documentation" ||
            s.fieldIds.length > 0),
      )
    ) {
      task = {
        ...task,
        state: "In Progress",
        currentStepId: body.stepId,
        stepStatus: { ...task.stepStatus, [body.stepId]: "in-progress" },
        changeRequest: { stepId: body.stepId, note },
      };
    } else return json({}, 400);
  }
  const version = randomUUID();
  task = {
    ...task,
    sharedVersion: version,
    updatedAt: new Date().toISOString(),
    audit: [
      ...task.audit,
      {
        id: version,
        at: new Date().toISOString(),
        actor: user.name,
        role: submit ? "worker" : "reviewer",
        action: submit
          ? old
            ? "Resubmitted for review"
            : "Submitted for review"
          : body.action === "return"
            ? "Changes requested"
            : "Report approved",
        detail: task.changeRequest?.note,
        humanConfirmation: true,
      },
    ],
  };
  const record = {
    owner,
    worker: old?.record.worker || user.name,
    version,
    task,
  };
  if (!parseReport(task))
    return json({ error: "Report history exceeds the supported limits." }, 422);
  const payload = JSON.stringify(record);
  if (Buffer.byteLength(payload) > 4000000) return json({}, 413);
  try {
    await put(path, payload, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: !!old,
      ifMatch: old?.etag,
    });
  } catch (error) {
    const conflict =
      error instanceof Error && /Precondition|AlreadyExists/.test(error.name);
    return json(
      {
        error: conflict
          ? "Report changed. Refresh before retrying."
          : "Storage unavailable. Retry later.",
      },
      conflict ? 409 : 503,
    );
  }
  return json(record);
}
