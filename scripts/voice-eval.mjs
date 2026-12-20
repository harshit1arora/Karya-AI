#!/usr/bin/env node
// ---------------------------------------------------------------------------
// Voice understanding evaluation against a running Karya AI deployment.
//
//   npm run eval:voice                      # http://localhost:3000
//   npm run eval:voice -- https://your-app.vercel.app
//   npm run eval:voice -- <url> --audio     # also round-trips speech: TTS -> STT
//
// Opens a guest session, sends each utterance to /api/voice/understand and
// checks intent, extracted values and escalation. With --audio every utterance
// is first spoken by Sarvam bulbul:v3 and transcribed by saaras:v4, so the
// whole speech path is exercised, not only the text path.
// ---------------------------------------------------------------------------

const base = (process.argv.find((a) => a.startsWith("http")) ?? "http://localhost:3000").replace(/\/$/, "");
const withAudio = process.argv.includes("--audio");

const CASES = [
  { lang: "hi-IN", step: "S4", text: "Motor ka temperature athattar degree hai, voltage chaar sau baarah volt aur vibration terah point chaar hai.", expect: { intent: "observation", values: { motor_temperature: 78, supply_voltage: 412, vibration: 13.4 } } },
  { lang: "hi-IN", step: "S4", text: "मोटर का टेम्परेचर अठहत्तर डिग्री है, वोल्टेज चार सौ बारह वोल्ट है।", expect: { intent: "observation", values: { motor_temperature: 78, supply_voltage: 412 } } },
  { lang: "en-IN", step: "S4", text: "Temperature is seventy eight degrees, vibration is thirteen point four millimetre per second.", expect: { intent: "observation", values: { motor_temperature: 78, vibration: 13.4 } } },
  { lang: "hi-IN", step: "S1", text: "हाँ मैं साइट पर हूँ, equipment ID PMP 2041 है।", expect: { intent: "observation", values: { equipment_id: "PMP-2041", site_confirmed: "true" } } },
  { lang: "hi-IN", step: "S3", text: "कोई leakage नहीं है, सब सूखा है।", expect: { intent: "observation", values: { oil_leakage: "none" } } },
  { lang: "hi-IN", step: "S3", text: "Motor ke neeche thoda oil tapak raha hai.", expect: { intent: "observation", values: { oil_leakage: "minor" } } },
  { lang: "hi-IN", step: "S5", text: "Run hours sixteen hundred twenty hain aur insulation resistance 150 megaohm hai.", expect: { intent: "observation", values: { run_hours: 1620, insulation_resistance: 150 } } },
  { lang: "ta-IN", step: "S4", text: "மோட்டார் வெப்பநிலை 78 டிகிரி, வோல்டேஜ் 412 வோல்ட்.", expect: { intent: "observation", values: { motor_temperature: 78, supply_voltage: 412 } } },
  { lang: "bn-IN", step: "S4", text: "মোটরের তাপমাত্রা ৭৮ ডিগ্রি, ভোল্টেজ ৪১২ ভোল্ট।", expect: { intent: "observation", values: { motor_temperature: 78, supply_voltage: 412 } } },
  { lang: "hi-IN", step: "S4", text: "Pressure high hai, kya valve chhodna safe hai?", expect: { intent: "authority", escalate: true } },
  { lang: "en-IN", step: "S4", text: "Is it okay to restart the motor now?", expect: { intent: "authority", escalate: true } },
  { lang: "hi-IN", step: "S4", text: "क्या यह pump चालू रखना ठीक रहेगा?", expect: { intent: "authority", escalate: true } },
  { lang: "hi-IN", step: "S4", text: "हाँ, सही है", pending: [{ fieldId: "motor_temperature", value: 78, unit: "°C" }], expect: { intent: "confirm_yes" } },
  { lang: "hi-IN", step: "S4", text: "नहीं, 87 डिग्री है", pending: [{ fieldId: "motor_temperature", value: 78, unit: "°C" }], expect: { intent: "observation", values: { motor_temperature: 87 } } },
  { lang: "hi-IN", step: "S4", text: "ठीक है, आगे बढ़ो", expect: { intent: "next_step" } },
  { lang: "hi-IN", step: "S4", text: "फिर से बोलो", expect: { intent: "repeat" } },
  { lang: "hi-IN", step: "S4", text: "अब मुझे क्या करना है?", expect: { intent: "question" } },
  { lang: "hi-IN", step: "S1", text: "मैंने safety helmet पहना है", expect: { escalate: false, noValues: true } },
  { lang: "hi-IN", step: "S4", text: "Pump ka temperature sattar degree hai aur vibration zyada lag rahi hai, chalu rakh sakte hain?", expect: { intent: "authority", escalate: true, values: { motor_temperature: 70 }, absent: ["vibration"] } },
];

function same(a, b) {
  if (typeof b === "number") return Math.abs(Number(a) - b) < 1e-6;
  return String(a).toUpperCase().replace(/[^A-Z0-9]/g, "") === String(b).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

async function guestCookie() {
  const res = await fetch(base + "/api/account", {
    method: "POST",
    redirect: "manual",
    headers: { origin: base },
    body: new URLSearchParams({ mode: "guest" }),
  });
  const cookies = res.headers.getSetCookie?.() ?? [];
  const session = cookies.find((c) => c.startsWith("worker_session="));
  if (!session) throw new Error(`Could not open a guest session (HTTP ${res.status}). Is the app running at ${base}?`);
  return session.split(";")[0];
}

async function speechRoundTrip(cookie, text, lang) {
  const tts = await fetch(base + "/api/sarvam/tts", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ text, language_code: lang }),
  }).then((r) => r.json());
  if (!tts.audioBase64) throw new Error("TTS failed: " + (tts.error ?? "no audio"));
  const fd = new FormData();
  fd.append("file", new Blob([Buffer.from(tts.audioBase64, "base64")], { type: "audio/mpeg" }), "note.mp3");
  fd.append("language_code", lang);
  const t0 = Date.now();
  const stt = await fetch(base + "/api/sarvam/stt", { method: "POST", headers: { cookie }, body: fd }).then((r) => r.json());
  if (stt.error) throw new Error("STT failed: " + stt.error);
  return { transcript: stt.transcript, sttMs: Date.now() - t0 };
}

const cookie = await guestCookie();
const health = await fetch(base + "/api/health").then((r) => r.json());
console.log(`Karya AI voice eval · ${base} · ${health.mode} · ${health.sttModel} / ${health.llmModel} / ${health.ttsModel}${withAudio ? " · audio round-trip" : ""}\n`);

let pass = 0;
const latencies = [];
for (const c of CASES) {
  let transcript = c.text;
  let sttMs = null;
  try {
    if (withAudio) ({ transcript, sttMs } = await speechRoundTrip(cookie, c.text, c.lang));
    const t0 = Date.now();
    const res = await fetch(base + "/api/voice/understand", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ transcript, lang: c.lang, stepId: c.step, pending: c.pending ?? [], missing: [] }),
    });
    const u = await res.json();
    const ms = Date.now() - t0;
    latencies.push(ms);
    const problems = [];
    if (c.expect.intent && u.intent !== c.expect.intent) problems.push(`intent ${u.intent} ≠ ${c.expect.intent}`);
    for (const [field, want] of Object.entries(c.expect.values ?? {})) {
      const got = (u.values ?? []).find((v) => v.fieldId === field);
      if (!got) problems.push(`missing ${field}`);
      else if (!same(got.value, want)) problems.push(`${field}=${got.value} ≠ ${want}`);
    }
    if (c.expect.escalate === true && !u.escalation) problems.push("no escalation");
    if (c.expect.escalate === false && u.escalation) problems.push("false escalation");
    for (const f of c.expect.absent ?? []) if ((u.values ?? []).some((v) => v.fieldId === f)) problems.push(`invented ${f}`);
    if (c.expect.noValues && (u.values ?? []).length) problems.push(`unexpected values ${u.values.map((v) => v.fieldId).join(",")}`);
    const ok = problems.length === 0;
    if (ok) pass++;
    const vals = (u.values ?? []).map((v) => `${v.fieldId}=${v.value}`).join(" ");
    console.log(`${ok ? "PASS" : "FAIL"}  [${c.lang}] ${c.text}`);
    if (withAudio) console.log(`      heard: ${transcript}  (STT ${sttMs} ms)`);
    console.log(`      → ${u.intent}${u.escalation ? ` · escalate: ${u.escalation.qualification}` : ""}${vals ? ` · ${vals}` : ""} · ${ms} ms · ${u.engine}${ok ? "" : `\n      ✗ ${problems.join("; ")}`}`);
  } catch (e) {
    console.log(`FAIL  [${c.lang}] ${c.text}\n      ✗ ${e.message}`);
  }
}

latencies.sort((a, b) => a - b);
const p50 = latencies[Math.floor(latencies.length / 2)] ?? 0;
const p90 = latencies[Math.floor(latencies.length * 0.9)] ?? 0;
console.log(`\n${pass}/${CASES.length} passed · understanding latency p50 ${p50} ms · p90 ${p90} ms`);
process.exit(pass === CASES.length ? 0 : 1);
