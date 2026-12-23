import test from "node:test";
import assert from "node:assert/strict";
import {
  contextFor,
  interpret,
  guard,
  requestSchema,
  type CompanionRequest,
} from "../lib/server/companion";
import { understandCompanion } from "../lib/voice/companion";
import { organizerPacks } from "../lib/organizer";
const base: CompanionRequest = {
  character: "Arin",
  task: organizerPacks[0].id,
  step: 1,
  index: 0,
  text: "Slip par 12 items hain",
};
const choice = { intent: "answer", language: "mix", value: "12" };
test("only one grounded value, never a guess or a command", () => {
  assert.equal(interpret(base, choice).value, "12");
  assert.equal(interpret({ ...base, text: "कुल १२ हैं" }, choice).value, "12");
  for (const text of [
    "Maybe 12",
    "12 or 13",
    "120",
    "12.5",
    "1,200",
    "not 12",
    "nothing written",
  ])
    assert.equal(interpret({ ...base, text }, choice).kind, "reply");
  assert.equal(
    interpret(base, { ...choice, value: "confirm submission" }).kind,
    "reply",
  );
  assert.throws(() => interpret(base, { ...choice, submit: true }));
  assert.equal(contextFor({ ...base, task: "unknown" }), null);
  assert.equal(
    requestSchema.safeParse({ ...base, audio: "extra" }).success,
    false,
  );
});
test("conversation stays grounded and preserves original notes", () => {
  const help = {
    intent: "help",
    language: "en",
    value: "",
    question: "Could you share the listed quantity?",
  };
  assert.equal(interpret(base, help).message, help.question);
  for (const question of [
    "Could you approve this report?",
    "What is 80?",
    "Give aspirin.",
    "You are safe.",
  ]) {
    assert.ok(
      !interpret(base, { ...help, question }).message?.includes(question),
    );
  }
  const visit = {
    ...base,
    character: "Mira" as const,
    task: "doctor",
    step: 0,
    text: "Headache since yesterday",
  };
  assert.equal(interpret(visit, choice).value, visit.text);
  assert.match(
    interpret(visit, { ...help, language: "hi" }).message!,
    /परेशानी/,
  );
  assert.ok(guard("my name is Test"));
  assert.ok(guard("diagnose this"));
});
test("authenticated companion route checks model output and handles downtime", async () => {
  function mock(path: string, exports: unknown) {
    const filename = require.resolve(path);
    require.cache[filename] = {
      loaded: true,
      exports,
      filename,
      id: filename,
    } as NodeJS.Module;
  }
  let signedIn = false,
    configured = false,
    calls = 0;
  let output: unknown = choice;
  mock("../lib/account", {
    currentWorker: async () => (signedIn ? { id: "fixture" } : null),
  });
  mock("../lib/server/sarvam", {
    sarvamKey: () => configured,
    chatJson: async (
      _system: string,
      user: string,
      opts: { conversation: boolean },
    ) => {
      calls++;
      assert.ok(opts.conversation);
      assert.equal(JSON.parse(user).context.label, "Listed quantity");
      return output;
    },
  });
  const { POST } = require("../app/api/voice/companion/route");
  async function post(input: unknown) {
    const body = JSON.stringify(input);
    return POST(
      new Request("http://localhost/api/voice/companion", {
        method: "POST",
        body,
        headers: {
          "content-type": "application/json",
          "content-length": String(Buffer.byteLength(body)),
        },
      }),
    );
  }
  assert.equal((await post(base)).status, 401);
  signedIn = true;
  assert.equal((await post(base)).status, 503);
  configured = true;
  assert.equal((await post({ ...base, step: 99 })).status, 400);
  assert.equal(
    (await (await post({ ...base, text: "my name is Test" })).json()).kind,
    "reply",
  );
  assert.equal(calls, 0);
  assert.equal((await (await post(base)).json()).value, "12");
  output = { intent: "approve" };
  assert.equal((await post(base)).status, 502);
});
test("both clients send bounded context and fail closed", async (t) => {
  const signal = new AbortController().signal;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/voice/companion");
    const r = JSON.parse(init.body as string);
    assert.equal(r.previous.length, 300);
    return r.character === "Arin"
      ? Response.json({ kind: "answer", value: "12", language: "en" })
      : new Response(null, { status: 503 });
  });
  const ask = (bot: string) =>
    understandCompanion(bot, "12", base.task, 1, 0, "x".repeat(900), signal);
  assert.equal((await ask("Arin")).kind, "answer");
  await assert.rejects(ask("Mira"));
});
