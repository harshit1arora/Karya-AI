import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newCase,
  recordTurn,
  timelineConflict,
  includesOnset,
  consultIssue,
} from "../lib/consult";
import { compose, languageOf } from "../lib/converse";
import { command } from "../lib/liveVoice";
import { responseFor } from "../lib/dialogue";
import { durations } from "../lib/duration";
import { blocker, parseReport } from "../lib/report-policy";

test("one confirmed note covers concern and explicit duration across languages", () => {
  for (const [note, lang] of [
    ["I have a cough for two days", "en"],
    ["सात दिनों से खाँसी है", "hi"],
    ["Mujhe teen din se fever hai", "mix"],
    ["पेशेंट को चार दिन से फीवर है", "mix"],
    ["सिक्स डेज़ से खाँसी है", "mix"],
  ] as const) {
    assert.equal(languageOf(note), lang);
    const t = recordTurn(newCase(), 0, note, "data:audio/wav;base64,YQ==");
    assert.equal(t.currentStepId, "C3", note);
    assert.equal(t.fields.entry1.value, note);
    assert.equal(t.evidence.filter((e) => e.type === "audio").length, 1);
    assert.equal(
      t.evidence.find((e) => e.id === t.fields.entry1.evidenceId)?.transcript,
      note,
    );
    assert.ok(
      compose("confirm", lang, newCase(), 0, "", note).text.includes(note),
    );
    assert.ok(
      compose("observe", lang, t, 2, "after-confirm").text.includes(
        String(durations(note).parts[0].amount),
      ),
    );
    const revised = recordTurn(t, 2, "It started eight days ago");
    assert.ok(timelineConflict(revised));
    assert.equal(revised.fields.entry2, undefined);
    assert.ok(blocker(revised));
    const complete = recordTurn(
      recordTurn(t, 2, "Visible mark"),
      3,
      "What should the clinician verify?",
    );
    complete.stepStatus.C5 = "completed";
    assert.ok(parseReport(complete));
    assert.equal(consultIssue(complete), null);
    assert.equal(blocker(complete), null);
  }
});
test("uncertain timing, ages and unrelated durations never skip the timeline", () => {
  for (const note of [
    "fever",
    "for two days",
    "fever for two or three days",
    "fever for two days and pain for three weeks",
    "two years old with a cough",
    "maybe fever for two days",
    "cough every two hours",
    "कल से खांसी है",
  ])
    assert.equal(includesOnset(note), false, note);
  assert.equal(recordTurn(newCase(), 0, "Cough").currentStepId, "C2");
});
test("natural confirmations, repeat requests and fractional units", () => {
  for (const input of ["Yes, that's right.", "हाँ।", "haan ji", "जी हाँ", "yes"])
    assert.equal(command(input), "confirm", input);
  for (const input of ["yes but no", "yes, prescribe it", "हाँ लेकिन नहीं"])
    assert.notEqual(command(input), "confirm");
  assert.equal(responseFor("कृपया दोबारा बोले", newCase(), 1), "time");
  assert.equal(durations("a quarter of an hour").parts[0].amount, 0.25);
  assert.equal(durations("सिक्स डेज़").parts[0].amount, 6);
});
test("changing the original concern refreshes linked timing but keeps manual timing", () => {
  const initial = recordTurn(newCase(), 0, "Cough for two days");
  const updated = recordTurn(initial, 0, "Fever for four days");
  assert.equal(updated.fields.entry1.value, "Fever for four days");
  const removed = recordTurn(updated, 0, "Fever");
  assert.equal(removed.currentStepId, "C2");
  assert.equal(removed.fields.entry1, undefined);
  const manual = recordTurn(removed, 1, "Three days");
  const edited = recordTurn(manual, 0, "Cough for two days");
  assert.equal(edited.fields.entry1.value, "Three days");
  assert.ok(timelineConflict(edited));
});
