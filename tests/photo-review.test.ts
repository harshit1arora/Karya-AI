import { test } from "node:test";
import assert from "node:assert/strict";
import { addEntry, newCase } from "../lib/consult";
import { locate, comparePhoto, photoIssue } from "../lib/photo-review";
import { blocker, parseReport, submission } from "../lib/report-policy";
const rect = { x: 0.08, y: 0.3, w: 0.5, h: 0.08 };
const marks = locate([
  { ...rect, text: "Temp: 38.5 C" },
  { ...rect, y: 0.6, text: "Duration: 3 days" },
]);
test("recognition keeps supported readings and coordinates only", () => {
  assert.deepEqual(
    marks.map((m) => m.value),
    ["38.5 °C", "3 days"],
  );
  assert.equal(marks[1].y, 0.6);
  assert.deepEqual(
    locate([
      { ...rect, text: "Sample name" },
      { ...rect, text: "2 to 4 days" },
      { ...rect, text: "Age 3 years" },
    ]),
    [],
  );
  assert.equal(comparePhoto(marks, ["१०१.३ F", "72 hours"]), null);
  assert.match(comparePhoto(marks, ["दो दिन"])!, /3 days against 2 days/);
  assert.match(comparePhoto(marks, ["37.2 C"])!, /38.5/);
  assert.match(
    comparePhoto(locate([{ ...rect, text: "Pulse 80 bpm" }]), ["84 BPM"])!,
    /84 bpm/,
  );
});
function sample() {
  let t = addEntry(newCase(), 0, "Cough");
  t = addEntry(t, 1, "Three days");
  t = addEntry(
    t,
    2,
    "Form reads 38.5 C",
    undefined,
    "data:image/jpeg;base64,YQ==",
  );
  const image = t.evidence.find((e) => e.type === "photo")!;
  image.photoReview = {
    marks: structuredClone(marks),
    checked: true,
    sourceId: t.fields.entry2.evidenceId!,
  };
  t = addEntry(t, 3, "What should the clinician review?");
  t.stepStatus.C5 = "completed";
  return { t, image };
}
test("photo overlay and source links survive submission and edits block contradictions", () => {
  const { t, image } = sample();
  const parsed = parseReport(JSON.parse(JSON.stringify(t)))!;
  assert.equal(blocker(parsed), null);
  const report = submission(parsed);
  assert.deepEqual(
    report.evidence.find((e) => e.id === image.id)?.photoReview,
    image.photoReview,
  );
  assert.ok(report.escalations[0].relatedEvidenceIds.includes(image.id));
  const changed = addEntry(t, 1, "Two days");
  changed.stepStatus.C5 = "completed";
  assert.match(blocker(changed)!, /3 days against 2 days/);
  assert.equal(
    photoIssue(addEntry(changed, 2, "Retaken without the form")),
    null,
  );
});
test("unchecked, detached, malformed and out-of-bounds readings cannot pass", () => {
  const { t, image } = sample();
  const review = image.photoReview!;
  review.checked = false;
  assert.ok(blocker(t));
  review.checked = true;
  review.sourceId = t.fields.entry1.evidenceId!;
  assert.ok(blocker(t));
  review.sourceId = t.fields.entry2.evidenceId!;
  review.marks[0].value = "unknown";
  assert.ok(blocker(t));
  review.marks[0].x = 0.99;
  assert.equal(parseReport(t), null);
});
