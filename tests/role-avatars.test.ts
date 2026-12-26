import { test } from "node:test";
import assert from "node:assert/strict";
import { professions } from "../lib/professions";
import { portrait } from "../lib/portrait";
import { kits } from "../lib/wardrobe";
import { roleTasks } from "../lib/role-tasks";
import {
  practiceFor,
  newAssignment,
  inspect,
  recordField,
  advance,
  slots,
} from "../lib/organizer";
test("each worker has two distinct rendered companions", () => {
  const frames = new Set<string>();
  for (const role of professions) {
    for (const female of [true, false]) {
      const data = new Uint8ClampedArray(160 * 160 * 4);
      const ctx = {
        createImageData: () => ({ data }),
        putImageData: () => {},
      } as unknown as CanvasRenderingContext2D;
      portrait(ctx, 160, role)(female, 0, 0, { open: 0, round: 0 }, 0, true);
      assert.ok(data.some(Boolean));
      frames.add(Buffer.from(data).toString("base64"));
    }
  }
  assert.equal(frames.size, 14);
  assert.equal(new Set(professions.map((role) => kits[role].tool)).size, 7);
});
test("each role has its own draft, required evidence and reviewable task", () => {
  const ids = new Set<string>();
  for (const role of professions) {
    const p = practiceFor(role);
    assert.ok(roleTasks(role).matches.test(p.title), role);
    let t = newAssignment(p);
    ids.add(t.id);
    assert.ok(inspect(p, t).failures.length);
    for (const s of p.config.steps) {
      for (const f of s.fields) {
        t = recordField(
          t,
          f,
          s.id,
          f.type === "choice"
            ? f.choices![0]
            : f.type === "number"
              ? "10"
              : "A12",
        );
        for (const slot of slots(f)) {
          assert.ok(inspect(p, t).failures.some((r) => r.stepId === s.id));
          t.evidence.push({
            ...slot,
            stepId: s.id,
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
            dataUrl: "data:image/jpeg;base64,"+Buffer.from(slot.id).toString("base64"),
          });
        }
      }
      t = advance(p, t);
    }
    assert.equal(inspect(p, t).failures.length, 0, role);
    assert.equal(inspect(p, t).alerts.length, 0, role);
    if (p.config.rules.length) {
      const s = p.config.steps[2];
      const changed = recordField(t, s.fields[0], s.id, "11");
      assert.ok(inspect(p, changed).alerts.length, role);
    }
  }
  assert.equal(ids.size, 7);
});
