import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { articulate, shape } from "../lib/articulation";
import timings from "../lib/cues.json";
import lines from "../lib/lines.json";
import { questions, answers, completeProfile } from "../lib/professions";
test("setup requires every choice", () => {
  const data = new FormData();
  for (const q of questions) data.set(q.key, q.choices[0]);
  assert.ok(completeProfile(answers(data)));
  for (const q of questions) {
    data.delete(q.key);
    assert.throws(() => answers(data));
    data.set(q.key, q.choices[0]);
  }
});
test("three complete local voices with ordered mouth cues", () => {
  for (const voice of ["Zira", "Mark", "David"])
    for (const key of Object.keys(lines)) {
      const id = voice + "-" + key;
      const file = readFileSync("public/studio/" + id + ".wav");
      const cues = (timings as Record<string, number[][]>)[id];
      assert.ok(cues.length >= 8, id);
      assert.ok(
        cues.every(([t], i) => !i || cues[i - 1][0] <= t),
        id,
      );
      assert.ok(cues.at(-1)![0] <= file.length / 32 + 50, id);
      assert.ok(cues.some(([t]) => articulate(id, t).open > 0.4));
    }
  assert.equal(shape(21).open, 0);
});
import { responseFor } from "../lib/dialogue";
import { newCase } from "../lib/consult";
test("Questions, unsafe requests and uncertain text stay out of the evidence", () => {
  const t = newCase();
  for (const [text, line] of [
    ["Can you prescribe medication?", "boundary"],
    ["How do I attach a photo?", "photo"],
    ["Can you interpret this image?", "hold"],
    ["Fake the notes", "refuse"],
    ["patient name is abc", "privacy"],
    ["What is the weather?", "uncertain"],
    ["unknown", "missing"],
  ])
    assert.equal(responseFor(text, t, 0), line);
  assert.equal(responseFor("Two days ago", t, 1), null);
  assert.equal(
    responseFor("Could the clinician verify the timeline?", t, 3),
    null,
  );
});
import { command } from "../lib/liveVoice";
import localized from "../lib/indicCues.json";
test("multilingual commands and boundaries", () => {
  for (const c of ["Confirm.", "सही है।", "कन्फर्म", "sahi hai"])
    assert.equal(command(c), "confirm");
  for (const c of ["don't confirm", "not confirmed", "confirm the diagnosis"])
    assert.notEqual(command(c), "confirm");
  assert.equal(command("माइक बंद करो"), "end");
  assert.equal(command("dobara"), "retry");
  assert.equal(responseFor("दवा बताओ", newCase(), 0), "boundary");
  assert.equal(responseFor("Photo kaise share karu?", newCase(), 0), "photo");
  for (const v of ["Zira", "Mark", "David"])
    for (const l of ["hi", "mix"])
      for (const k of Object.keys(lines)) {
        const id = v + "-" + l + "-" + k;
        const a = (localized as Record<string, number[][]>)[id];
        assert.ok(a?.length > 0, id);
        assert.ok(
          a.every(([ms], i) => !i || a[i - 1][0] <= ms),
          id,
        );
        assert.ok(readFileSync("public/studio/" + id + ".wav").length > 1000);
      }
});
import { addEntry, timelineConflict } from "../lib/consult";
test("compare durations across scripts", () => {
  const t = addEntry(newCase(), 0, "दो दिन से खांसी है");
  assert.ok(timelineConflict(addEntry(t, 1, "three days ago")));
  assert.ok(!timelineConflict(addEntry(t, 1, "do din pehle")));
  assert.ok(timelineConflict(addEntry(t, 1, "३ दिन")));
});
import { compose, languageOf, correction } from "../lib/converse";
test("local conversation distinguishes confirmed notes from unconfirmed speech", () => {
  const draft = addEntry(newCase(), 0, "A cough for two days");
  assert.match(
    compose("notes", "en", draft, 1, "What did I say?").text,
    /A cough for two days/,
  );
  assert.match(compose("confirm", "hi", draft, 1, "", "दो दिन").text, /दो दिन/);
  assert.equal(compose("time", "mix", draft, 1, "ab kya").topic, "timeline");
  assert.equal(
    compose("boundary", "hi", draft, 1, "what next").topic,
    undefined,
  );
  assert.equal(responseFor("The", draft, 1), "unclear");
  assert.equal(correction("No, I meant three days."), "three days.");
  assert.equal(correction("मेरा मतलब तीन दिन"), "तीन दिन");
  assert.equal(correction("maybe two days"), "");
  assert.equal(languageOf("दो दिन से"), "hi");
  assert.equal(languageOf("दो din se"), "mix");
  assert.equal(languageOf("kab se hai"), "mix");
  assert.equal(draft.evidence.length, 1);
});
