import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compilePack,
  organizerPacks,
  newAssignment,
  advance,
  inspect,
  recordField,
  slots,
  organizerIssue,
} from "../lib/organizer";
import { parseReport, blocker, submission, correctionIssue } from "../lib/report-policy";
import { evaluateRules } from "../lib/rules";
import type { Task, Evidence } from "../lib/types";

const p = organizerPacks[0];
function input(t: Task, id: string, value: string) {
  const s = p.config.steps.find((s) => s.fields.some((f) => f.id === id))!;
  return recordField(
    t,
    s.fields.find((f) => f.id === id)!,
    s.id,
    value,
  );
}
function slip(): Evidence {
  return {
    ...slots(p.config.steps[1].fields[0])[0],
    stepId: "receipt",
    capturedAt: "now",
    service: "worker-entry",
    version: 1,
    quality: "good",
    qualityMetrics: {
      luminance: 123,
      sharpness: 68,
      contrast: 55,
      verdict: "good",
      reason: "fixture",
    },
    dataUrl: "data:image/jpeg;base64,YQ==",
  };
}
function completed() {
  let t = advance(p, input(newAssignment(p), "reference", "Test shipment 1"));
  t = input(t, "listed", "12");
  t.evidence.push(slip());
  t = advance(p, t);
  return advance(p, input(input(t, "counted", "10"), "condition", "Intact"));
}
test("organizer returns require new content at the requested step", () => {
  const task = completed();
  task.changeRequest = { stepId:"receipt",note:"Retake the slip" };
  assert.ok(correctionIssue(task,input(task,"counted","12")));
  assert.ok(correctionIssue(task,input(task,"listed","12")));
  const revised = structuredClone(task);
  const image = revised.evidence.find(e=>e.type==="document")!;
  image.capturedAt="later";
  assert.ok(correctionIssue(task,revised));
  image.dataUrl="data:image/jpeg;base64,Yg==";
  assert.equal(correctionIssue(task,revised),null);
});
test("the organizer definition rejects duplicate, unsafe, missing and circular references", () => {
  for (const bad of [
    { ...p.config, id: "constructor" },
    { ...p.config, unexpected: true },
    { ...p.config, steps: [] },
    { ...p.config, steps: [...p.config.steps, ...p.config.steps] },
    ...[
      { left: "missing" },
      { left: "difference" },
      { left: "reference" },
      { op: "eval" },
      { right: 0, op: "divide" },
    ].map((change) => ({
      ...p.config,
      calculations: [{ ...p.config.calculations[0], ...change }],
    })),
    { ...p.config, rules: [{ ...p.config.rules[0], right: "note" }] },
  ])
    assert.throws(() => compilePack(bad));
});
test("sequential steps reject missing, blurry and mislinked evidence", () => {
  const t = newAssignment(p);
  assert.throws(() => advance(p, t));
  assert.throws(() => advance(p, { ...completed(), stepStatus: t.stepStatus }));
  const draft = advance(p, input(t, "reference", "Delivery A"));
  const receipt = input(draft, "listed", "4");
  assert.throws(() => advance(p, receipt));
  for (const change of [
    { stepId: "count" },
    { quality: "blurred" as const },
    { qualityMetrics: { ...slip().qualityMetrics!, sharpness: 0 } },
    { dataUrl: undefined },
    { id: "unrelated" },
  ])
    assert.throws(() =>
      advance(p, {
        ...receipt,
        evidence: [...receipt.evidence, { ...slip(), ...change }],
      }),
    );
  assert.equal(
    advance(p, { ...receipt, evidence: [...receipt.evidence, slip()] })
      .currentStepId,
    "count",
  );
});
test("the server recalculates, preserves provenance, flags discrepancies and rejects stale versions", () => {
  const t = completed();
  assert.equal(blocker(t), null);
  assert.ok(parseReport(t));
  const results = inspect(p, t);
  assert.equal(results.calculations[0].value, -2);
  assert.deepEqual(results.calculations[0].ids, [
    "counted:note",
    "listed:note",
    "listed:document:0",
  ]);
  assert.equal(evaluateRules(t)[0].result, "warn");
  results.calculations[0].value = 900;
  const saved = submission({ ...t, organizerResults: results });
  assert.equal(saved.organizerResults?.calculations[0].value, -2);
  assert.equal(saved.escalations.length, 1);
  assert.equal(saved.escalations[0].relatedEvidenceIds.length, 3);
  assert.equal(parseReport({ ...saved, packVersion: "unknown" }), null);
  assert.equal(parseReport({ ...saved, id: "practice-consult" }), null);
  assert.equal(parseReport({ ...saved, packId: "unregistered" }), null);
  assert.ok(
    blocker({
      ...t,
      evidence: t.evidence.filter((e) => e.type !== "document"),
    }),
  );
  t.fields.counted.value = 12;
  assert.ok(blocker(t));
});
test("editing an earlier input invalidates subsequent confirmations and updates dependent values", () => {
  const t = completed();
  const changed = advance(
    p,
    input({ ...t, currentStepId: "receipt" }, "listed", "10"),
  );
  assert.equal(changed.stepStatus.count, "in-progress");
  assert.ok(blocker(changed));
  const done = advance(p, changed);
  assert.equal(blocker(done), null);
  assert.equal(inspect(p, done).calculations[0].value, 0);
  assert.equal(submission(done).escalations.length, 0);
  for (const v of ["-1", "2.2", "90000", "1e3", "NaN", " "])
    assert.ok(blocker(input(done, "counted", v)), v);
  assert.ok(blocker(input(done, "condition", "Invented")));
});
test("custom packs support chained calculations, explicit precision, division by zero and blocking comparisons", () => {
  const custom = compilePack({
    ...p.config,
    calculations: [
      ...p.config.calculations,
      {
        id: "ratio",
        label: "ratio",
        op: "divide",
        left: "counted",
        right: "listed",
        precision: 3,
      },
      {
        id: "percent",
        label: "percent",
        op: "multiply",
        left: "ratio",
        right: 100,
        precision: 1,
      },
      {
        id: "total",
        label: "total",
        op: "add",
        left: "listed",
        right: "counted",
        precision: 0,
      },
    ],
    rules: [{ ...p.config.rules[0], severity: "block" }],
  });
  const t = completed();
  assert.deepEqual(
    inspect(custom, t).calculations.map((c) => c.value),
    [-2, 0.833, 83.3, 22],
  );
  assert.ok(organizerIssue(custom, t));
  assert.equal(organizerIssue(custom, input(t, "counted", "12")), null);
  const zero = compilePack({
    ...p.config,
    calculations: [
      {
        ...p.config.calculations[0],
        op: "divide",
        left: "listed",
        right: "counted",
      },
    ],
  });
  assert.ok(inspect(zero, input(t, "counted", "0")).failures.length);
});
test("minimum media counts require independent sources", () => {
  const config = structuredClone(p.config);
  config.steps[1].fields[0].evidence[0].min = 2;
  const pack = compilePack(config),
    t = completed();
  assert.ok(organizerIssue(pack, t));
  t.evidence.push({ ...slip(), ...slots(config.steps[1].fields[0])[1] });
  assert.match(organizerIssue(pack, t)!, /different source/);
  t.evidence.at(-1)!.dataUrl = "data:image/jpeg;base64,Yg==";
  assert.equal(organizerIssue(pack, t), null);
});

import { stage, turn } from "../lib/task-talk";
test("conversation cannot bypass step order or required slip", () => {
  const t = newAssignment(p),
    c = { index: 0 };
  for (const msg of ["skip", "Next", "confirm submission", "edit counted"])
    assert.equal(turn(p, t, c, msg).task, t);
  const first = turn(p, t, c, "Receipt A");
  const step = turn(p, first.task, first.cursor, "Next");
  assert.equal(turn(p, step.task, c, "-1").task, step.task);
  const listed = turn(p, step.task, c, "twelve");
  assert.equal(listed.task.fields.listed.value, 12);
  assert.equal(stage(p, listed.task, listed.cursor).slot?.type, "document");
  assert.equal(
    turn(p, listed.task, listed.cursor, "next").task.currentStepId,
    "receipt",
  );
});
test("submission requires an explicit request and immediate confirmation", () => {
  const t = completed(),
    c = { index: 0 };
  const pending = turn(p, t, c, "Submit report").cursor;
  assert.ok(pending.pending);
  const misheard = turn(p,t,c,"Summet report.");
  assert.ok(misheard.cursor.pending);
  assert.ok(!misheard.submit);
  assert.ok(!turn(p,t,pending,"Summet report.").submit);
  for (const msg of ["cancel", "yes", "repeat", "no"])
    assert.ok(!turn(p, t, pending, msg).cursor.pending);
  assert.ok(!turn(p, t, c, "confirm submission").submit);
  assert.ok(turn(p, t, pending, "confirm submission").submit);
  const edit = turn(p, t, pending, "edit listed");
  assert.equal(
    edit.task.evidence.some((e) => e.type === "document"),
    false,
  );
  assert.ok(!turn(p, edit.task, edit.cursor, "confirm submission").submit);
  assert.ok(
    !turn(p, { ...t, state: "Expert Review" }, pending, "confirm submission")
      .submit,
  );
});
