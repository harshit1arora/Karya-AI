import { test } from "node:test";
import assert from "node:assert/strict";
import { durationText, durations, conflictBetween } from "../lib/duration";
import { languageOf, compose } from "../lib/converse";
import { newCase, addEntry, timelineConflict } from "../lib/consult";
import { responseFor } from "../lib/dialogue";

test("duration equivalence across scripts and units", () => {
  for (const [raw, expected] of [
    ["दो दिन से खाँसी है", "2 days"],
    ["तीन घंटे पहले", "3 hours"],
    ["पंद्रह मिनट से", "15 minutes"],
    ["साढ़े चार घंटे से", "4.5 hours"],
    ["दो हफ्ते पहले", "2 weeks"],
    ["ढाई घंटे", "2.5 hours"],
    ["एक घंटा और तीस मिनट", "90 minutes"],
    ["बीस मिनट पहले", "20 minutes"],
    ["चार डेज़ से फीवर है", "4 days"],
    ["saadhe chaar ghante", "4.5 hours"],
    ["do din pehle", "2 days"],
    ["पौने तीन घंटे", "2.75 hours"],
    ["सवा घंटा", "1.25 hours"],
    ["one and a half hours", "1.5 hours"],
    ["half an hour", "0.5 hours"],
    ["twenty-five minutes", "25 minutes"],
    ["३.५ days", "3.5 days"],
    ["48hrs", "48 hours"],
    ["बयालीस मिनट", "42 minutes"],
    ["तीन महीने", "3 months"],
  ]) {
    const d = durations(raw);
    assert.equal(d.ambiguous, false, raw);
    assert.equal(d.parts.length, 1, raw);
    assert.equal(durationText(d.parts[0], "en"), expected, raw);
  }
  assert.equal(conflictBetween("दो दिन", "48 hours"), false);
  assert.equal(conflictBetween("ढाई घंटे", "150 minutes"), false);
  assert.equal(conflictBetween("one hour and thirty minutes", "डेढ़ घंटे"), false);
  assert.equal(conflictBetween("२ दिन", "two weeks"), true);
  assert.equal(conflictBetween("2 months", "60 days"), false);
});
test("avoid inferring units and reducing ranges to one endpoint", () => {
  for (const s of [
    "दो से तीन दिन",
    "2–3 days",
    "two or three hours",
    "2 3 din",
    "दो तीन घंटे",
  ])
    assert.equal(durations(s).ambiguous, true, s);
  for (const s of ["2", "पाँच", "three", "3 से"])
    assert.equal(responseFor(s, newCase(), 1), "unclear", s);
  assert.equal(responseFor("do din se", newCase(), 1), null);
  assert.equal(durations("दोस्त से बात हुई").parts.length, 0);
  assert.equal(durations("दिन भर").parts.length, 0);
});
test("auto follows language turns without modifying evidence", () => {
  let l = languageOf("It started yesterday");
  assert.equal(l, "en");
  l = languageOf("साढ़े चार घंटे पहले", l);
  assert.equal(l, "hi");
  assert.equal(languageOf("Confirm", l), "hi");
  l = languageOf("कल से fever hai", l);
  assert.equal(l, "mix");
  assert.equal(languageOf("How much is left?", l), "en");
  const t = addEntry(newCase(), 0, "दो दिन से", "audio");
  const updated = addEntry(t, 1, "three days ago");
  assert.equal(timelineConflict(updated), true);
  assert.equal(t.evidence[0].transcript, "दो दिन से");
  assert.match(compose("confirm", "hi", t, 1, "", "ढाई घंटे").text, /2.5 घंटे/);
});

test("regional duration words and compounded units survive language switches", () => {
  for (const [words, expected] of [
    ["ஏழு நிமிடங்கள்", 7],
    ["ఎనిమిది నిమిషాలు", 8],
    ["ಒಂಬತ್ತು ನಿಮಿಷಗಳು", 9],
    ["ਦਸ ਮਿੰਟ", 10],
    ["नऊ मिनिट", 9],
    ["আট মিনিট", 8],
    ["સાત મિનિટ", 7],
    ["ആറ് മിനിറ്റ്", 6],
    ["دس منٹ", 10],
    ["দহ মিনিট", 10],
    ["सात मिनेट", 7],
    ["اٺ منٽ", 8],
    ["दश निमेषाः", 10],
    ["एक तास आणि तीस मिनिट", 90],
    ["இரண்டு மணி மற்றும் 15 நிமிடங்கள்", 135],
    ["دو گھنٹے اور 5 منٹ", 125],
  ] as const) {
    assert.deepEqual(
      durations(words).parts,
      [{ amount: expected, unit: 1 }],
      words,
    );
  }
  assert.equal(durations("दोन ते तीन दिवस").ambiguous, true);
});

test("misheard code-mixed units trigger clarification without inventing a duration", () => {
  const text = "6 देशे खासी है.";
  assert.equal(durations(text).parts.length, 0);
  assert.equal(responseFor(text, newCase(), 1), "unclear");
});
