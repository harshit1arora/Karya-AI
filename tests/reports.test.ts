import { jobs } from "../lib/assignments";
import { blankHandover, recordStep } from "../lib/handover";
import { isReviewer } from "../lib/reviewer";
import test from "node:test";
import assert from "node:assert/strict";
import { buildSeedTasks } from "../lib/seed";
import { runTests } from "../lib/evaluation";
import {
  parseReport,
  blocker,
  submission,
  acceptRemote,
} from "../lib/report-policy";
import { allowed, tooLarge } from "../lib/limits";
import { useAppStore } from "../store/useAppStore";

function fixture() {
  // Node has no canvas. Use metadata fixtures, never claim to measure pixels.
  Object.defineProperty(globalThis, "document", {
    value: { createElement: () => ({ getContext: () => null }) },
    configurable: true,
  });
  try {
    const t = buildSeedTasks()[2];
    t.stepStatus.S8 = "completed";
    for (const e of t.evidence.filter(
      (e) => e.type === "photo" || e.type === "document",
    )) {
      e.quality = "good";
      e.dataUrl = "data:image/jpeg;base64,YQ==";
    }
    return t;
  } finally {
    Reflect.deleteProperty(globalThis, "document");
  }
}
test("complete practice report passes and keeps practice classification", () => {
  const t = fixture();
  assert.ok(parseReport(t));
  assert.equal(blocker(t), null);
  assert.equal(submission({ ...t, synthetic: false }).synthetic, true);
});
test("reject malformed, stale and incomplete reports", () => {
  const t = fixture();
  for (const change of [
    { packId: "other" },
    { packVersion: "old" },
    { conflicts: null },
    { fields: { x: {} } },
    { evidence: [null] },
    { evidence: [...t.evidence, t.evidence[0]] },
  ])
    assert.equal(parseReport({ ...t, ...change }), null);
  t.stepStatus.S1 = "not-started";
  assert.ok(blocker(t));
});
test("missing files, detached facts and invalid measurements prevent approval", () => {
  const t = fixture();
  t.evidence[0].dataUrl = undefined;
  assert.ok(blocker(t));
  const u = fixture();
  u.fields.run_hours.evidenceId = "unknown";
  assert.ok(blocker(u));
  const v = fixture();
  v.fields.supply_voltage.value = 900;
  assert.ok(blocker(v));
  const w = fixture();
  w.fields.motor_temperature.alternates = [{ value: 60, evidenceId: "E-105" }];
  assert.ok(blocker(w));
});
test("review history and escalations survive replacement of a returned report", () => {
  const old = fixture();
  old.audit = [
    {
      id: "review",
      at: "date",
      actor: "Reviewer",
      role: "reviewer",
      action: "Changes requested",
    },
  ];
  const edited = fixture();
  edited.escalations = [];
  edited.audit = [{ ...old.audit[0], action: "Approved" }];
  const next = submission(edited, old);
  assert.deepEqual(next.audit, old.audit);
  assert.deepEqual(next.escalations, old.escalations);
});
test("remote decisions outrank device clock skew", () => {
  const local = { ...fixture(), updatedAt: "2099", sharedVersion: "old" };
  assert.ok(
    acceptRemote(local, { ...local, sharedVersion: "new", updatedAt: "2025" }),
  );
  assert.equal(acceptRemote(local, local), false);
});
test("typed readings and live speech retain their actual source IDs", () => {
  for (const audio of [undefined, "data:audio/webm;base64,YQ=="]) {
    const t = fixture();
    t.fields = {};
    t.currentStepId = "S4";
    useAppStore.setState({ tasks: [t] });
    useAppStore
      .getState()
      .submitUtterance(t.id, "Motor temperature 78 degrees Celsius", {
        simulated: false,
        audio,
      });
    const updated = useAppStore.getState().tasks[0],
      source = updated.evidence.at(-1)!;
    assert.equal(updated.fields.motor_temperature.evidenceId, source.id);
    assert.equal(source.type, audio ? "audio" : "note");
    assert.equal(source.dataUrl, audio);
  }
});
test("exploratory evaluation has no automatic pass", () => {
  Object.defineProperty(globalThis, "document", {
    value: { createElement: () => ({ getContext: () => null }) },
    configurable: true,
  });
  try {
    assert.equal(
      runTests("nothing measured").find((r) => r.id === "T7")?.status,
      "not-evaluated",
    );
  } finally {
    Reflect.deleteProperty(globalThis, "document");
  }
});
test("rate and size limits reject excess requests and reset", () => {
  assert.equal(allowed("x", 1, 0), true);
  assert.equal(allowed("x", 1, 1), false);
  assert.equal(allowed("x", 1, 60000), true);
  assert.ok(tooLarge(new Request("https://example.org"), 10));
  assert.ok(
    tooLarge(
      new Request("https://example.org", {
        headers: { "content-length": "11" },
      }),
      10,
    ),
  );
});

test("invalid units, enum values and silence cannot become measurements", () => {
  const t = fixture();
  t.fields.supply_voltage.unit = undefined;
  assert.ok(blocker(t));
  const u = fixture();
  u.fields.oil_leakage.value = "unclear";
  assert.ok(blocker(u));
  const v = fixture();
  v.fields.run_hours.value = "hours";
  assert.ok(blocker(v));
});

test("shared report API isolates workers and preserves decisions across resubmission", async () => {
  assert.equal(isReviewer("review@example.com", undefined), false);
  const worker = { id: "alice", name: "Alice" },
    reviewer = {
      id: "expert",
      name: "Expert",
      verifiedEmail: "review@example.com",
    };
  let session: typeof worker | null = null;
  const records = new Map<string, string>();
  function mock(path: string, exports: unknown) {
    const filename = require.resolve(path);
    require.cache[filename] = {
      loaded: true,
      exports,
      filename,
      id: filename,
    } as NodeJS.Module;
  }
  mock("../lib/account", { currentWorker: async () => session });
  mock("@vercel/blob", {
    get: async (path: string) =>
      records.has(path)
        ? {
            stream: new Response(records.get(path)).body,
            blob: { etag: "tag" },
          }
        : null,
    put: async (path: string, body: string, options: { ifMatch?: string }) => {
      assert.equal(options.ifMatch, records.has(path) ? "tag" : undefined);
      records.set(path, body);
    },
    list: async ({ prefix }: { prefix: string }) => ({
      blobs: [...records.keys()]
        .filter((path) => path.startsWith(prefix))
        .map((pathname) => ({ pathname, etag: "tag" })),
    }),
  });
  // Use the real allowlist rule without Next's server-only bundler marker.
  mock("../lib/report-access", {
    canReview: (u: typeof reviewer) =>
      isReviewer(u.verifiedEmail, " REVIEW@example.com "),
  });
  const { GET, POST } =
    require("../app/api/reports/route") as typeof import("../app/api/reports/route");
  const url = "https://local.test/api/reports";
  const get = (query = "") =>
    GET(
      new Request(url + query, {
        headers: { "x-workspace": session?.id || "" },
      }),
    );
  const post = (data: object, space = session?.id || "") => {
    const body = JSON.stringify(data);
    return POST(
      new Request(url, {
        method: "POST",
        body,
        headers: {
          "content-length": String(Buffer.byteLength(body)),
          origin: "https://local.test",
          "x-workspace": space,
        },
      }),
    );
  };
  assert.equal((await get()).status, 401);
  session = worker;
  assert.equal((await get("?queue=1")).status, 403);
  const task = fixture(),
    id = task.id,
    owner = worker.id;
  const submit = { action: "submit", id, task };
  assert.equal((await post(submit, "other")).status, 403);
  assert.equal(
    (await post({ ...submit, task: { ...task, fields: {} } })).status,
    422,
  );
  const first = await post(submit);
  assert.equal(first.status, 200);
  const { version } = await first.json();
  assert.equal((await post(submit)).status, 409);
  session = { id: "bob", name: "Bob" };
  assert.equal((await (await get()).json()).record, undefined);
  assert.equal(
    (await post({ action: "approve", id, owner, version })).status,
    403,
  );
  session = reviewer;
  assert.equal((await (await get("?queue=1")).json()).record.version, version);
  assert.equal(
    (await post({ action: "approve", id, owner, version })).status,
    422,
  );
  const returned = await post({
    action: "return",
    id,
    owner,
    version,
    note: "Retake",
    stepId: "S4",
  });
  assert.equal(returned.status, 200);
  const second = await returned.json();
  assert.equal(second.task.stepStatus.S4, "in-progress");
  session = worker;
  assert.equal(
    (await post({ ...submit, version: second.version, task: second.task }))
      .status,
    422,
  );
  assert.equal((await post({...submit,version:second.version,task})).status,422);
  const newPhoto=task.evidence.find(e=>e.stepId==="S4" && e.type==="photo" && !e.supersededBy);
  assert.ok(newPhoto);
  newPhoto.dataUrl="data:image/jpeg;base64,Yg==";
  const revised = await post({
    ...submit,
    version: second.version,
    task: { ...task, audit: [] },
  });
  assert.equal(revised.status, 200);
  const third = await revised.json();
  assert.ok(
    third.task.audit.some((e: { detail: string }) => e.detail === "Retake"),
  );
  session = reviewer;
  assert.equal(
    (
      await post({
        action: "approve",
        id,
        owner,
        version: third.version,
        note: "Reviewed by expert",
      })
    ).status,
    200,
  );
  session = worker;
  const final = (await (await get()).json()).record.task;
  assert.equal(final.state, "Reviewed");
  assert.equal(final.escalations[0].status, "answered");
  let clinic = blankHandover(jobs.Doctor);
  for (const [i, type] of (["photo", "note", "document"] as const).entries()) {
    const stepId = "R" + (i + 1);
    clinic = recordStep(
      clinic,
      stepId,
      [
        {
          id: "e" + i,
          stepId,
          type,
          label: ["Stock photo", "Worker count", "Document photo"][i],
          capturedAt: "now",
          quality: "good",
          service: "worker-entry",
          version: 1,
          transcript: i ? "3" : undefined,
          dataUrl: i === 1 ? undefined : "data:image/jpeg;base64,YQ==",
        },
      ],
      i ? 3 : undefined,
    );
  }
  clinic.stepStatus.R4 = "completed";
  const submitted = await post({
    action: "submit",
    id: clinic.id,
    task: clinic,
  });
  assert.equal(submitted.status, 200);
  session = reviewer;
  const decision = {
    owner,
    id: clinic.id,
    action: "return",
    version: (await submitted.json()).version,
    note: "Check paperwork",
  };
  assert.equal((await post({ ...decision, stepId: "S4" })).status, 400);
  const correction = await post({ ...decision, stepId: "R3" });
  assert.equal(correction.status, 200);
  const returnedClinic = await correction.json();
  assert.equal(returnedClinic.task.currentStepId, "R3");
  session = worker;
  assert.equal((await post({action:"submit",id:clinic.id,task:clinic,version:returnedClinic.version})).status,422);
  clinic.evidence.find(e=>e.stepId==="R3")!.dataUrl="data:image/jpeg;base64,Yg==";
  const again = await post({
    action: "submit",
    id: clinic.id,
    task: clinic,
    version: returnedClinic.version,
  });
  assert.equal(again.status, 200);
  session = reviewer;
  const ok = await post({
    owner,
    id: clinic.id,
    action: "approve",
    version: (await again.json()).version,
  });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).task.state, "Reviewed");
  {
    const { newCase, recordTurn } = await import("../lib/consult");
    let clinic = recordTurn(newCase(), 0, "Cough for two days");
    clinic = recordTurn(clinic, 2, "Dry cough");
    clinic = recordTurn(clinic, 3, "Please review the observation");
    clinic.stepStatus.C5 = "completed";
    session = worker;
    const sendClinic = (task: typeof clinic) =>
      post({
        id: task.id,
        action: "submit",
        version: task.sharedVersion,
        task,
      });
    const original = await (await sendClinic(clinic)).json();
    session = reviewer;
    const correction = {
      owner,
      action: "return",
      version: original.version,
      id: clinic.id,
      note: "Clarify the observation.",
    };
    assert.equal((await post({ ...correction, stepId: "C5" })).status, 400);
    const feedback = await (await post({ ...correction, stepId: "C3" })).json();
    assert.equal(feedback.task.currentStepId, "C3");
    session = worker;
    const unchanged = recordTurn(feedback.task, 2, "Dry cough");
    unchanged.stepStatus.C5 = "completed";
    assert.equal((await sendClinic(unchanged)).status, 422);
    const fixed = recordTurn(feedback.task, 2, "Dry cough observed twice");
    fixed.stepStatus.C5 = "completed";
    const sent = await (await sendClinic(fixed)).json();
    assert.equal(sent.task.state, "Expert Review");
    assert.equal(sent.task.changeRequest, undefined);
    assert.equal(sent.task.escalations.length, 1);
    assert.ok(
      sent.task.escalations[0].relatedEvidenceIds.includes(
        fixed.fields.entry2.evidenceId,
      ),
    );
    assert.ok(
      !sent.task.escalations[0].relatedEvidenceIds.includes(
        clinic.fields.entry2.evidenceId,
      ),
    );
    assert.equal((await sendClinic(fixed)).status, 409);
    session = reviewer;
    const decision = await post({
      owner,
      id: clinic.id,
      version: sent.version,
      action: "approve",
      note: "Correction recorded.",
    });
    assert.equal((await decision.json()).task.state, "Reviewed");
  }
});

test("a spoken safety question is retained for expert review without changing readings", () => {
  const t = fixture();
  t.escalations = [];
  const question = "Is this equipment safe to operate?";
  const audio = "data:audio/webm;base64,YQ==";
  useAppStore.setState({ tasks: [t] });
  useAppStore
    .getState()
    .submitUtterance(t.id, question, { simulated: false, audio });
  const updated = useAppStore.getState().tasks[0];
  const escalation = updated.escalations[0];
  assert.equal(escalation.status, "open");
  assert.equal(escalation.workerRequest, question);
  assert.equal(
    updated.evidence.find((e) => e.id === escalation.relatedEvidenceIds[0])
      ?.dataUrl,
    audio,
  );
  assert.deepEqual(updated.fields, t.fields);
});

test("a good replacement retires the blurred capture without losing the original", () => {
  const t = fixture();
  const original = t.evidence[0];
  original.quality = "blurred";
  assert.ok(blocker(t));
  useAppStore.setState({ tasks: [t] });
  useAppStore
    .getState()
    .addEvidence(t.id, { ...original, id: "retake", quality: "good" });
  const updated = useAppStore.getState().tasks[0];
  assert.equal(
    updated.evidence.find((e) => e.id === original.id)?.supersededBy,
    "retake",
  );
  assert.ok(updated.evidence.some((e) => e.id === "retake"));
  // A reading referencing the retired capture must be reconfirmed.
  assert.ok(blocker(updated));
});
