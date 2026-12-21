"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Mic,
  Square,
  CheckCircle2,
  CircleSlash,
  FlaskConical,
  Info,
  PlayCircle,
  RotateCcw,
  Scale,
  Timer,
  Wallet,
  XCircle,
} from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { Badge, Button, Card, CardHeader, Stat, Textarea } from "@/components/ui";
import { SyntheticChip } from "@/components/common";
import { COST_CARD, estimateCost, runTests, summarise, type TestResult } from "@/lib/evaluation";
import { TASK_PACK } from "@/lib/taskpack";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import { getField } from "@/lib/taskpack";
import { MicError, MicRecorder, transcribe, understandTurn, type UnderstandOut } from "@/lib/voice/client";

interface LiveRun {
  transcript: string;
  sttMs?: number;
  understanding: UnderstandOut | null;
  error?: string;
}

const CRITERIA = [
  { name: "Outcome quality", weight: 25, where: "Dossier + Validation Centre", href: "/app/dossiers" },
  { name: "Indian speech performance", weight: 20, where: "Tests T1, T2, T7", href: "#tests" },
  { name: "Reliability and safe failure", weight: 15, where: "Tests T3–T6 + escalation flow", href: "#tests" },
  { name: "Technical execution", weight: 15, where: "Audit trail + workflow state", href: "/app/audit" },
  { name: "Evidence and evaluation", weight: 10, where: "This lab + evidence vault", href: "/app/evidence" },
  { name: "Latency and cost", weight: 10, where: "Cost card below", href: "#cost" },
  { name: "Billion Voices reality test", weight: 5, where: "Test T7", href: "#tests" },
];

export default function EvaluationPage() {
  const notify = useAppStore((s) => s.notify);
  const liveApi = useAppStore((s) => s.liveApi);
  // Tests touch canvas, so they only run in the browser — never during prerender.
  const [results, setResults] = useState<TestResult[]>([]);
  const [judge, setJudge] = useState("");
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<LiveRun | null>(null);
  const [recording, setRecording] = useState(false);
  const mic = useRef<MicRecorder | null>(null);
  const lang = useAppStore((s) => s.voice.lang);

  useEffect(() => () => mic.current?.close(), []);

  async function runLive(transcript: string, sttMs?: number) {
    const understanding = await understandTurn({ transcript, lang, stepId: "S4", pending: [], missing: [] });
    setLive({ transcript, sttMs, understanding, error: understanding ? undefined : "Understanding service unavailable" });
  }

  async function dictate() {
    if (recording) {
      mic.current?.stop();
      return;
    }
    mic.current ??= new MicRecorder();
    try {
      await mic.current.open();
    } catch (e) {
      notify(e instanceof MicError ? e.message : "Microphone unavailable", "warn");
      return;
    }
    setRecording(true);
    setLive(null);
    const rec = await mic.current.record({ noSpeechMs: 8000 });
    setRecording(false);
    mic.current.close();
    if (rec.cancelled || rec.noSpeech) {
      notify("No speech detected — try again closer to the microphone", "warn");
      return;
    }
    setRunning(true);
    const stt = await transcribe(rec.blob, lang);
    if (stt.error || !stt.transcript) {
      setRunning(false);
      setLive({ transcript: "", sttMs: stt.latencyMs, understanding: null, error: stt.error ?? "Nothing was transcribed" });
      return;
    }
    setJudge(stt.transcript);
    setResults(runTests(stt.transcript));
    await runLive(stt.transcript, stt.latencyMs);
    setRunning(false);
  }

  useEffect(() => {
    setResults(runTests());
  }, []);

  const summary = summarise(results);
  const chart = results
    .filter((r) => r.status !== "not-evaluated")
    .map((r) => ({
      name: r.id,
      latency: r.latencyMs,
      fill: r.status === "pass" ? "var(--success)" : "var(--critical)",
    }));

  const cost = useMemo(() => estimateCost({ audioSeconds: 95, ttsChars: 420, turns: 7 }), []);

  function rerun() {
    setRunning(true);
    setTimeout(async () => {
      setResults(runTests(judge));
      if (liveApi && judge.trim()) await runLive(judge.trim());
      setRunning(false);
      notify("Evaluation re-run on this device", "ok");
    }, 120);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Evaluation lab</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Seven stress tests run the real code paths. Anything that cannot be measured is reported as
            <em> not evaluated</em>, never as a pass.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SyntheticChip />
          <Badge tone={liveApi ? "success" : "warning"} dot>
            {liveApi ? "live Sarvam key detected" : "demo pipeline"}
          </Badge>
          <Button size="sm" variant="primary" onClick={rerun} disabled={running}>
            <PlayCircle size={12} /> {running ? "Running…" : "Re-run all tests"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Passing" value={summary.pass} tone="success" icon={<CheckCircle2 size={13} />} />
        <Stat label="Failing" value={summary.fail} tone={summary.fail ? "critical" : "success"} icon={<XCircle size={13} />} />
        <Stat label="Not evaluated" value={summary.notEvaluated} tone="warning" icon={<CircleSlash size={13} />} />
        <Stat
          label="Median latency"
          value={`${Math.round(
            results.filter((r) => r.status !== "not-evaluated").map((r) => r.latencyMs).sort((a, b) => a - b)[
              Math.floor(results.filter((r) => r.status !== "not-evaluated").length / 2)
            ] ?? 0,
          )} ms`}
          hint="measured in this browser"
          icon={<Timer size={13} />}
        />
      </div>

      <Card>
        <CardHeader
          title="Stress-test results"
          subtitle="Each row states the input, what was expected, and what was actually measured"
          icon={<FlaskConical size={13} />}
          right={
            <Button size="sm" variant="ghost" onClick={rerun}>
              <RotateCcw size={11} /> re-run
            </Button>
          }
        />
        <div id="tests" className="divide-y divide-line">
          {results.map((r) => (
            <div key={r.id} className="px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10.5px] text-faint">{r.id}</span>
                <span className="text-[13px] font-semibold text-fg">{r.name}</span>
                <Badge
                  tone={r.status === "pass" ? "success" : r.status === "fail" ? "critical" : "warning"}
                  dot
                >
                  {r.status}
                </Badge>
                <Badge tone="neutral">{r.kind}</Badge>
                {r.latencyMs > 0 ? (
                  <span className="font-mono text-[10.5px] text-faint">{r.latencyMs} ms</span>
                ) : null}
              </div>

              <div className="mt-1.5 grid gap-1.5 md:grid-cols-3">
                <div className="rounded-md bg-bg px-2 py-1">
                  <div className="text-[10px] uppercase tracking-wide text-faint">Input</div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-fg">{r.input}</div>
                </div>
                <div className="rounded-md bg-bg px-2 py-1">
                  <div className="text-[10px] uppercase tracking-wide text-faint">Expected</div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-fg">{r.expected}</div>
                </div>
                <div
                  className={cn(
                    "rounded-md px-2 py-1",
                    r.status === "pass" ? "bg-success-soft" : r.status === "fail" ? "bg-critical-soft" : "bg-warning-soft",
                  )}
                >
                  <div className="text-[10px] uppercase tracking-wide text-faint">Measured</div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-fg">{r.measured}</div>
                </div>
              </div>

              {r.baseline !== "—" ? (
                <div className="mt-1.5 flex items-start gap-1.5 rounded-md border border-line px-2 py-1">
                  <Scale size={9} className="mt-0.5 shrink-0 text-muted" />
                  <div className="text-[10.5px] leading-snug text-muted">
                    <span className="font-semibold text-fg">Baseline: </span>
                    {r.baseline}
                  </div>
                </div>
              ) : null}
              {r.note ? (
                <div className="mt-1 flex items-start gap-1.5 text-[10.5px] leading-snug text-faint">
                  <Info size={9} className="mt-0.5 shrink-0" /> {r.note}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title="Measured latency per test" subtitle="Log scale is not applied — small is fast" icon={<BarChart3 size={13} />} />
          <div className="h-[170px] px-2 py-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: "var(--faint)" }} axisLine={false} tickLine={false} unit="ms" />
                <RTooltip
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                    fontSize: 11,
                    color: "var(--fg)",
                  }}
                  formatter={(v: number) => [`${v} ms`, "latency"]}
                />
                <Bar dataKey="latency" radius={[4, 4, 0, 0]} maxBarSize={40}>
                  {chart.map((c, i) => (
                    <Cell key={i} fill={c.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="border-t border-line px-3 py-2 text-[11px] text-faint">
            Timings are wall-clock on this device for extraction, vision analysis and rule evaluation. Network
            time is excluded because the demo pipeline is local.
          </div>
        </Card>

        <div className="space-y-3">
          <Card id="cost">
            <CardHeader
              title="Cost per completed task"
              subtitle="From the configured rate card — replace with your invoice"
              icon={<Wallet size={13} />}
              right={<Badge tone="primary">₹{cost.total.toFixed(2)}</Badge>}
            />
            <div className="space-y-1 p-3">
              {[
                ["Speech-to-text (95 s audio)", `₹${cost.stt.toFixed(2)}`, `₹${COST_CARD.sttPerMinuteInr}/min`],
                ["Text-to-speech (420 chars)", `₹${cost.tts.toFixed(2)}`, `₹${COST_CARD.ttsPer1kCharsInr}/1k chars`],
                ["Field extraction (7 turns)", `₹${cost.extraction.toFixed(2)}`, `₹${COST_CARD.extractionPerTurnInr}/turn`],
              ].map(([label, value, rate]) => (
                <div key={label} className="flex items-center justify-between border-b border-line/60 py-1 last:border-0">
                  <span className="text-[11.5px] text-muted">{label}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-[10px] text-faint">{rate}</span>
                    <span className="font-mono text-[11.5px] font-semibold text-fg">{value}</span>
                  </span>
                </div>
              ))}
              <p className="pt-1 text-[10.5px] leading-relaxed text-faint">{COST_CARD.notes}</p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Billion Voices reality test" subtitle="Give it an unseen utterance — no hardcoded answer" />
            <div className="space-y-1.5 p-3">
              <Textarea
                rows={2}
                value={judge}
                onChange={(e) => setJudge(e.target.value)}
                placeholder="e.g. Pump ka temperature sattar degree hai aur vibration zyada lag rahi hai — chalu rakh sakte hain?"
              />
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" onClick={rerun} disabled={running || recording}>
                  <PlayCircle size={12} /> Run on this input
                </Button>
                {liveApi ? (
                  <Button size="sm" variant={recording ? "danger" : "secondary"} onClick={() => void dictate()} disabled={running}>
                    {recording ? <Square size={12} /> : <Mic size={12} />} {recording ? "Stop" : "Speak it (live)"}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setJudge("");
                    setResults(runTests());
                  }}
                >
                  Clear
                </Button>
                <span className="text-[10.5px] text-faint">
                  {liveApi ? "Sarvam STT → grounded Sarvam-105B + rules → authority gate" : "runs extractor → validator → authority gate"}
                </span>
              </div>
              {recording ? <p className="text-[11.5px] text-primary">Listening… speak, then pause.</p> : null}
              {live ? (
                <div className="mt-1 space-y-1 rounded-lg border border-line bg-bg p-2 text-[11.5px]">
                  {live.error ? <div className="text-critical">{live.error}</div> : null}
                  {live.transcript ? (
                    <div>
                      <span className="text-faint">Transcript:</span> <span className="text-fg">“{live.transcript}”</span>
                    </div>
                  ) : null}
                  {live.understanding ? (
                    <>
                      <div>
                        <span className="text-faint">Intent:</span> <span className="font-medium text-fg">{live.understanding.intent}</span>
                        {live.understanding.escalation ? (
                          <span className="text-critical"> → escalated to {live.understanding.escalation.qualification}</span>
                        ) : null}
                      </div>
                      <div>
                        <span className="text-faint">Fields:</span>{" "}
                        {live.understanding.values.length
                          ? live.understanding.values
                              .map((v) => `${getField(v.fieldId)?.label ?? v.fieldId} = ${v.value}${v.unit ? " " + v.unit : ""} (${Math.round((v.confidence ?? 0) * 100)}%)`)
                              .join(" · ")
                          : "none extracted — the copilot would ask again"}
                      </div>
                      {live.understanding.answer ? (
                        <div>
                          <span className="text-faint">Answer:</span> {live.understanding.answer}
                        </div>
                      ) : null}
                      <div className="font-mono text-faint">
                        {live.sttMs ? `STT ${live.sttMs} ms · ` : ""}understanding {live.understanding.latencyMs} ms · {live.understanding.engine}
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Judging framework map"
          subtitle="Where each criterion is demonstrated in this build — no artificial overall score is produced"
        />
        <div className="divide-y divide-line">
          {CRITERIA.map((c) => (
            <div key={c.name} className="flex items-center gap-3 px-3.5 py-2">
              <span className="w-10 shrink-0 font-mono text-[12px] font-semibold text-primary">{c.weight}%</span>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-medium text-fg">{c.name}</div>
                <div className="text-[11px] text-muted">{c.where}</div>
              </div>
              <div className="hidden w-32 shrink-0 sm:block">
                <div className="h-1 w-full overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${c.weight * 4}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="border-t border-line bg-bg px-3.5 py-2 text-[11px] text-faint">
          Task pack: {TASK_PACK.id} · {TASK_PACK.version} · {TASK_PACK.steps.length} steps ·{" "}
          {TASK_PACK.fields.length} fields
        </div>
      </Card>
    </div>
  );
}
