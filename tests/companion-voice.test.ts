import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { recognize, voiceReply, speakerFor } from "../lib/voice/companion";

test("hands-free listener ends on silence and rearms without a tap", () => {
  const out: unknown[] = [];
  let processFrame: (chunk: number[][][]) => void = () => {};
  runInNewContext(readFileSync("public/studio/listener.js", "utf8"), {
    sampleRate: 16000,
    AudioWorkletProcessor: class {
      port = { postMessage: (m: unknown) => out.push(m) };
    },
    registerProcessor: (
      _: string,
      Listener: new () => { process: (arg: number[][][]) => void },
    ) => {
      const listener = new Listener();
      processFrame = listener.process.bind(listener);
    },
  });
  const play = (count: number, sample: number) => {
    for (let i = 0; i < count; i++) processFrame([[Array(128).fill(sample)]]);
  };
  play(80, 0);
  assert.equal(out.length, 0);
  for (let i = 0; i < 2; i++) {
    play(80, 0.1);
    play(20, 0);
    assert.equal(out.length, 1 + i * 2);
    play(70, 0);
    assert.equal(out.length, 2 + i * 2);
    assert.equal(out[i * 2], "start");
    assert.ok(ArrayBuffer.isView(out[i * 2 + 1]));
  }
});

test("both characters use the selected provider, speaker and cancellation signal", async (t) => {
  const signal = new AbortController().signal;
  const file = new Blob(["sample"], { type: "audio/wav" });
  let speaker = "";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(init.signal, signal);
    if (url === "/api/sarvam/stt") {
      const body = init.body as FormData;
      assert.equal(body.get("mode"), "codemix");
      assert.equal(body.get("language_code"), "unknown");
      assert.equal((body.get("file") as File).name, "note.wav");
      return Response.json({
        mode: "live",
        languageCode: "hi-IN",
        transcript: "दो दिन",
      });
    }
    if (url === "/local-transcript")
      return Response.json({ text: "two days", language: "en" });
    assert.equal(url, "/api/sarvam/tts");
    speaker = JSON.parse(String(init.body)).speaker;
    return Response.json({
      mode: "live",
      audioBase64: "YQ==",
      mime: "audio/mpeg",
    });
  });
  assert.equal(
    (await recognize(file, "auto", "en", false, signal)).text,
    "two days",
  );
  assert.deepEqual(await recognize(file, "mix", "en", true, signal), {
    text: "दो दिन",
    language: "hi",
  });
  for (const name of ["Mira", "Arin"]) {
    const src = await voiceReply("hello", "en", name, "Zira", signal);
    assert.equal(src, "data:audio/mpeg;base64,YQ==");
    assert.equal(speaker, speakerFor(name, "Zira"));
  }
  assert.notEqual(speakerFor("Mira", "Zira"), speakerFor("Arin", "Zira"));
});
test("missing credentials cannot generate a simulated conversation", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ mode: "simulated", transcript: "yes" }),
  );
  const signal = new AbortController().signal;
  await assert.rejects(recognize(new Blob(["1"]), "auto", "hi", true, signal));
  await assert.rejects(voiceReply("Hi", "en", "Mira", "Mark", signal));
});

test("recent regional context is a hint in auto and never overrides a manual switch", async (t) => {
  const hints: string[] = [];
  t.mock.method(globalThis, "fetch", async (_: string, init: RequestInit) => {
    hints.push(new Headers(init.headers).get("X-Language")!);
    return Response.json({ text: "", language: "ta" });
  });
  const signal = new AbortController().signal;
  await recognize(new Blob(), "auto", "ta", false, signal);
  await recognize(new Blob(), "en", "ta", false, signal);
  await recognize(new Blob(), "pa", "ta", false, signal);
  assert.deepEqual(hints, ["auto-ta", "en", "pa"]);
});
