import test from "node:test";
import assert from "node:assert/strict";
import { newCase, recordTurn } from "../lib/consult";
import { reportIntent, reportSpeech, revision } from "../lib/report-voice";
import { blocker } from "../lib/report-policy";

test("report review, edits and explicit submission commands are distinct", () => {
  for (const s of [
    "yes",
    "confirm",
    "don't submit report",
    "confirm submission?",
    "I said submit report",
    "do not confirm submission",
  ])
    assert.notEqual(reportIntent(s), "confirm");
  assert.equal(reportIntent("Read my report."), "read");
  assert.equal(reportIntent("edit timeline"), 1);
  assert.equal(reportIntent("सवाल बदलो"), 3);
  assert.equal(reportIntent("report bhejo"), "submit");
  assert.equal(reportIntent("हाँ, रिपोर्ट भेजो।"), "confirm");
  assert.equal(reportIntent("Confirm submission."), "confirm");
});
test("report reads linked notes once, retains checked photo values and blocks a conflict", () => {
  const start = recordTurn(newCase(), 0, "Cough for two days");
  const observed = recordTurn(
    start,
    2,
    "Pulse 80",
    undefined,
    "data:image/jpeg;base64,AAAA",
  );
  const photo = observed.evidence.find((e) => e.type === "photo")!;
  photo.photoReview = {
    checked: true,
    sourceId: observed.fields.entry2.evidenceId!,
    marks: [{ kind: "pulse", value: "80 bpm", x: 0, y: 0, w: 0.3, h: 0.2 }],
  };
  const task = recordTurn(observed, 3, "Please review the observation");
  task.stepStatus.C5 = "completed";
  const speech = reportSpeech(task, false).join(" ");
  assert.equal(speech.split("two days").length, 2);
  assert.match(speech, /80 bpm/);
  assert.equal(blocker(task), null);
  const edited = recordTurn(task, 1, "Five days");
  assert.notEqual(revision(edited), revision(task));
  assert.ok(blocker(edited));
});
test("long report passages fit the offline speech engine", () => {
  const chunks = reportSpeech(
    recordTurn(newCase(), 0, "एक बात ".repeat(280)),
    true,
  );
  assert.ok(
    chunks.length > 1 && chunks.every((x) => x.length > 0 && x.length <= 380),
  );
});

test("reviewer feedback, correction and resubmission are separate voice actions", () => {
  assert.equal(reportIntent("What needs fixing?"), "feedback");
  assert.equal(reportIntent("क्या बदलना है"), "feedback");
  assert.equal(reportIntent("fix it"), "fix");
  assert.equal(reportIntent("Resubmit report."), "submit");
  assert.equal(reportIntent("रिपोर्ट फिर भेजो"), "submit");
  assert.equal(reportIntent("confirm resubmission"), "confirm");
  assert.equal(reportIntent("don't resubmit report"), null);
});
