import { test } from "node:test";
import assert from "node:assert/strict";
import { changedTasks } from "../lib/live-api";
import { scriptLang, workerLang } from "../lib/voice/workspace";

test("live sync refetches only tasks whose version moved, appeared or vanished", () => {
  const known = [{ id: "a", version: 3 }, { id: "b", version: 1 }, { id: "gone", version: 2 }];
  const latest = [
    { id: "a", version: 3, state: "In Progress", updatedAt: "" },
    { id: "b", version: 2, state: "Expert Review", updatedAt: "" },
    { id: "new", version: 1, state: "Assigned", updatedAt: "" },
  ];
  assert.deepEqual(changedTasks(known, latest).sort(), ["b", "gone", "new"]);
  assert.deepEqual(changedTasks(known.slice(0, 1), latest.slice(0, 1)), []);
});

test("companion speech uses the worker's language and the reply's script", () => {
  assert.equal(workerLang({ language: "Tamil" }), "ta-IN");
  assert.equal(workerLang({ language: "English" }), "en-IN");
  assert.equal(workerLang(null), "hi-IN");
  assert.equal(scriptLang("मीटर सीरियल M-42 सुना", "en-IN"), "hi-IN");
  assert.equal(scriptLang("Maine meter serial suna", "hi-IN"), "hi-IN");
  // An English template for a Tamil speaker is translated before it is spoken.
  assert.equal(scriptLang("I heard meter serial M-42.", "ta-IN"), "en-IN");
  assert.equal(scriptLang("மீட்டர் எண்", "en-IN"), "ta-IN");
});
