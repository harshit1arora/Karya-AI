import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addEntry,
  consultIssue,
  newCase,
  timelineConflict,
} from "../lib/consult";
import { parseReport, blocker, submission } from "../lib/report-policy";
import { getPack } from "../lib/taskpack";
test("doctor case has distinct steps, sources and a mandatory human handoff", () => {
  let t = newCase();
  assert.equal(getPack(t.packId).steps[0].title, "Concern");
  assert.ok(blocker(t));
  assert.throws(() => addEntry(t, 0, " "));
  t = addEntry(t, 0, "Practice issue for 2 days", "data:audio/wav;base64,YQ==");
  t = addEntry(t, 1, "three days");
  assert.ok(timelineConflict(t));
  t = addEntry(t, 2, "Visible mark", undefined, "data:image/jpeg;base64,YQ==");
  t = addEntry(t, 3, "What needs follow-up?");
  t.stepStatus.C5 = "completed";
  assert.match(blocker(t)!, /durations/);
  t = addEntry(t, 1, "2 days");
  t.stepStatus.C5 = "completed";
  assert.ok(parseReport(t));
  assert.equal(blocker(t), null);
  assert.equal(submission(t).escalations[0].status, "open");
  assert.equal(t.evidence.length, 5);
  assert.ok(consultIssue({ ...t, escalations: [] }));
  t.fields.entry1.value = "changed";
  assert.ok(blocker(t));
});
