import test from "node:test";
import assert from "node:assert/strict";
import {
  regions,
  regional,
  nativeAction,
  promptIn,
  scriptOf,
} from "../lib/regional";
import { conflictBetween, durations } from "../lib/duration";
import { recordTurn, newCase } from "../lib/consult";
import { responseFor } from "../lib/dialogue";
import { blocker } from "../lib/report-policy";
import { recognize } from "../lib/voice/companion";

const samples = {
  ta: "இரண்டு நாட்கள்",
  te: "రెండు రోజులు",
  kn: "ಎರಡು ದಿನಗಳು",
  pa: "ਦੋ ਦਿਨ",
  mr: "दोन दिवस",
  bn: "দুই দিন",
  gu: "બે દિવસ",
  ml: "രണ്ട് ദിവസം",
  ur: "دو دن",
  as: "দুই দিন",
  ne: "दुई दिन",
  sd: "ٻه ڏينهن",
  sa: "द्वे दिनानि",
};
test("13 Regional modes forward explicit language codes and preserve native evidence", async (t) => {
  let code = "";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/local-transcript");
    assert.equal(new Headers(init.headers).get("X-Language"), code);
    return Response.json({ text: "", language: code });
  });
  assert.equal(regions.length, 13);
  for (const lang of regions) {
    code = lang;
    await recognize(
      new Blob(),
      lang,
      "en",
      false,
      new AbortController().signal,
    );
    const r = regional[lang];
    assert.equal(nativeAction(lang, r[7]), "yes");
    assert.equal(nativeAction(lang, r[8]), "retry");
    assert.equal(nativeAction(lang, r[10]), "read");
    assert.equal(nativeAction(lang, r[11]), "send");
    assert.equal(nativeAction(lang, r[12]), "approve");
    assert.equal(nativeAction(lang, "no " + r[12]), undefined);
    assert.equal(promptIn(lang, "time", ""), r[2]);
    assert.deepEqual(
      durations(samples[lang]).parts,
      [{ amount: 2, unit: 3 }],
      lang,
    );
    assert.ok(conflictBetween(samples[lang], "three days"), lang);
    let task = recordTurn(newCase(), 0, "A dry cough");
    task = recordTurn(task, 1, samples[lang]);
    task = recordTurn(task, 2, "Observed coughing");
    task = recordTurn(task, 3, r[4]);
    task.stepStatus.C5 = "completed";
    assert.equal(blocker(task), null, lang);
    assert.equal(task.evidence[1].transcript, samples[lang]);
  }
});
test("typed inputs handle regional scripts, private identifiers, durations and authority boundaries", () => {
  assert.equal(scriptOf("எனக்கு இருமல்"), "ta");
  assert.equal(responseFor("माझे नाव सुमित", newCase(), 0), "privacy");
  assert.equal(responseFor("௯௮௭௬௫௪௩௨௧௦", newCase(), 0), "privacy");
  assert.equal(responseFor("ఏ మందు తీసుకోవాలి?", newCase(), 0), "boundary");
  assert.equal(responseFor("ಎರಡು ದಿನಗಳು", newCase(), 1), null);
  for (const sample of [
    "২ দিন",
    "२ दिवस",
    "୨ days",
    "௨ நாட்கள்",
    "૨ દિવસ",
    "੨ ਦਿਨ",
    "۲ دن",
    "೨ ದಿನಗಳು",
    "౨ రోజులు",
    "൨ ദിവസം",
  ])
    assert.equal(durations(sample).parts[0]?.amount, 2, sample);
});
