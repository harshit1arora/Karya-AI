import { test } from "node:test";
import assert from "node:assert/strict";
import {
  professions,
  professionOf,
  answers,
  questions,
} from "../lib/professions";
test("every profession survives setup and profile editing", () => {
  const data = new FormData();
  for (const q of questions.slice(1)) data.set(q.key, q.choices[0]);
  assert.throws(() => answers(data));
  for (const p of professions) {
    data.set("profession", p);
    assert.equal(answers(data).profession, p);
    assert.equal(professionOf(p), p);
  }
  data.set("profession", "reviewer");
  assert.throws(() => answers(data));
  assert.equal(professionOf("unknown"), "Other field work");
});
import { jobs, prompts, nextAction } from "../lib/assignments";
test("profiles have distinct, relevant assignments and steps", () => {
  assert.equal(
    new Set(Object.values(jobs).map((j) => j.key)).size,
    professions.length,
  );
  assert.match(prompts(jobs.Doctor)[0], /dressing/);
  assert.match(prompts(jobs.Plumber)[0], /fittings/);
  assert.match(prompts(jobs.Electrician)[0], /switches/);
  assert.doesNotMatch(JSON.stringify(jobs.Doctor), /pipe|motor|pump|plumb/i);
  assert.equal(nextAction(), "Start");
});
import {
  blankHandover,
  recordStep,
  countOf,
  difference,
} from "../lib/handover";
import { getPack } from "../lib/taskpack";
import { blocker, parseReport, submission } from "../lib/report-policy";
import type { Evidence } from "../lib/types";
function proof(stepId: string, transcript?: string): Evidence {
  return {
    id: "e" + stepId,
    stepId,
    label:
      stepId === "R1"
        ? "Stock photo"
        : stepId === "R2"
          ? "Count"
          : "Document photo",
    type: stepId === "R1" ? "photo" : stepId === "R2" ? "note" : "document",
    quality: "good",
    capturedAt: new Date().toISOString(),
    version: 1,
    service: "worker-entry",
    transcript,
    dataUrl: stepId === "R2" ? undefined : "data:image/jpeg;base64,YQ==",
  };
}
for (const role of professions.filter((r) => r !== "Maintenance technician")) {
  test(role + " follows the declared pack through review", () => {
    const job = jobs[role];
    let task = blankHandover(job);
    assert.equal(getPack(task.packId).title, job.title);
    assert.ok(blocker(task));
    task = recordStep(task, "R1", [proof("R1")]);
    task = recordStep(task, "R2", [proof("R2", "४")], 4);
    task = recordStep(task, "R3", [proof("R3", "6")], 6);
    task.stepStatus.R4 = "completed";
    assert.ok(blocker(task));
    assert.equal(difference(task), -2);
    task = recordStep(task, "R3", [proof("R3", "4")], 4);
    task.stepStatus.R4 = "completed";
    assert.ok(parseReport(task));
    assert.equal(blocker(task), null);
    assert.equal(submission(task).state, "Expert Review");
    assert.equal(nextAction(submission(task)), "View submitted report");
    task.fields.listed.evidenceId = "eR1";
    assert.ok(blocker(task));
    task.fields.listed.evidenceId = "eR3";
    task.evidence[0].quality = "blurred";
    assert.ok(blocker(task));
    task.evidence[0].quality = "good";
    task.evidence[0].dataUrl = undefined;
    assert.ok(blocker(task));
  });
}
test("counts never guess unclear speech", () => {
  assert.equal(countOf("७"), 7);
  for (const input of ["", "12 or 2", "-2", "4.6", "is it safe?", "10000"])
    assert.equal(countOf(input), null);
});
