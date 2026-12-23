// Run after next build. Only loopback requests, no credentials or provider calls.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
const listener = createServer();
listener.listen(0, "127.0.0.1");
await once(listener, "listening");
const port = String(listener.address().port);
listener.close();
await once(listener, "close");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  { stdio: "inherit", windowsHide: true },
);
const url = "http://127.0.0.1:" + port;
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Server stopped before checks");
    try {
      const response = await fetch(url + "/api/health", {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) break;
    } catch {}
    await delay(200);
  }
  for (const [path, status, method = "GET"] of [
    ["/", 200],
    ["/login", 200],
    ["/login?mode=signup", 200],
    ["/app", 307],
    ["/app/review", 307],
    ["/api/reports", 401],
    ["/api/reports?queue=1", 401],
    ["/api/reports", 401, "POST"],
    ["/api/voice/companion",401,"POST"],
    ["/api/voice/understand", 401, "POST"],
    ["/api/sarvam/stt", 401, "POST"],
    ["/api/sarvam/tts", 401, "POST"],
    ["/api/sarvam/extract", 401, "POST"],
  ]) {
    const response = await fetch(url + path, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, status, path);
    if (status === 307)
      assert.equal(
        new URL(response.headers.get("location"), url).pathname,
        "/login",
      );
    console.log(method, path, status);
    await response.body?.cancel();
  }
} finally {
  server.kill();
}
