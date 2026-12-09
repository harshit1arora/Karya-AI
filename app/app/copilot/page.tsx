"use client";
import {useRouter} from "next/navigation";
import {requirements} from "@/lib/step-requirements";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCheck,
  CirclePlay,
  Info,
  Languages,
  Link2,
  MessageSquare,
  Mic,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Badge, Button, Card, Input, Tabs } from "@/components/ui";
import { ChecklistPanel } from "@/components/copilot/ChecklistPanel";
import { IntelPanel } from "@/components/copilot/IntelPanel";
import { CaptureDialog } from "@/components/copilot/CaptureDialog";
import { VoiceOrb, type OrbState } from "@/components/copilot/VoiceOrb";
import { ConfidenceMeter } from "@/components/common";
import { useAppStore } from "@/store/useAppStore";
import { TASK_PACK } from "@/lib/taskpack";
import { STEP_PROMPTS } from "@/lib/i18n";
import { renderSyntheticPhoto } from "@/lib/demo-images";
import { sttRequest, speakLocally, ttsRequest } from "@/lib/sarvam";
import { evaluateRules, ruleSummary } from "@/lib/rules";
import { fmtTime, nowISO, uid } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { Evidence, LangCode } from "@/lib/types";

const DEMO_LINES: Record<string, { text: string; label: string }> = {
  S1: { text: "Haan main site par hoon, equipment ID PMP 2041 hai.", label: "Site + ID (code-mixed)" },
  S3: { text: "Motor ke side mein thoda oil leakage dikh raha hai, leakage minor hai.", label: "Leak observation" },
  S4: {
    text: "Motor ka temperature seventy-eight degrees Celsius hai, supply voltage 412 volt aur vibration 13.4 mm/s hai.",
    label: "Measurements (numbers as words)",
  },
  S5: { text: "Service log ke hisaab se run hours 1620 ghante hain.", label: "Run hours from document" },
  S7: { text: "Bearing noise DE side par hai, thoda seep bhi dikh raha hai.", label: "Remarks" },
};

const ESCALATION_LINE = { text: "Kya yeh pump chalu rakhna safe hai?", label: "Out-of-authority question" };

export default function CopilotPage() {
  const router=useRouter();
  const tasks = useAppStore((s) => s.tasks);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const setActiveTask = useAppStore((s) => s.setActiveTask);
  const voice = useAppStore((s) => s.voice);
  const lang = voice.lang;
  const liveApi = useAppStore((s) => s.liveApi);
  const submitUtterance = useAppStore((s) => s.submitUtterance);
  const setCurrentStep = useAppStore((s) => s.setCurrentStep);
  const completeStep = useAppStore((s) => s.completeStep);
  const addEvidence = useAppStore((s) => s.addEvidence);
  const retakeEvidence = useAppStore((s) => s.retakeEvidence);
  const confirmField = useAppStore((s) => s.confirmField);
  const rejectField = useAppStore((s) => s.rejectField);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const notify = useAppStore((s) => s.notify);

  const task = tasks.find((t) => t.id === activeTaskId) ?? tasks[0];

  const [orb, setOrb] = useState<OrbState>("ready");
  const [text, setText] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [mobilePanel, setMobilePanel] = useState("chat");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [playingTts, setPlayingTts] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamEnd = useRef<number>(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const step = TASK_PACK.steps.find((s) => s.id === task?.currentStepId);
  const outcomes = useMemo(() => (task ? evaluateRules(task) : []), [task]);
  const summary = ruleSummary(outcomes);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [task?.messages.length]);

  const pushStepPrompt = useCallback(
    (stepId: string) => {
      if (!task) return;
      const p = STEP_PROMPTS[stepId];
      if (!p) return;
      const textOut = lang === "hi-IN" ? p.hi : p.en;
      useAppStore.setState((s) => ({
        tasks: s.tasks.map((t) =>
          t.id !== task.id
            ? t
            : {
                ...t,
                messages: [
                  ...t.messages,
                  {
                    id: uid("m"),
                    role: "copilot" as const,
                    kind: "prompt" as const,
                    text: textOut,
                    at: nowISO(),
                    stepId,
                    lang,
                  },
                ],
              },
        ),
      }));
      if (voice.spokenInstructions) speak(textOut);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [task, lang, voice.spokenInstructions],
  );

  async function speak(content: string) {
    if (!content) return;
    setSpeaking(true);
    setOrb("speaking");
    try {
      if (liveApi) {
        const res = await ttsRequest(content, lang);
        if (res.audioBase64) {
          const audio = new Audio(`data:${res.mime ?? "audio/wav"};base64,${res.audioBase64}`);
          await audio.play().catch(() => undefined);
          await new Promise<void>((r) => {
            audio.onended = () => r();
            setTimeout(r, 12000);
          });
          setSpeaking(false);
          setOrb("ready");
          return;
        }
      }
      const ok = speakLocally(content, lang);
      if (!ok) notify("This browser has no speech synthesis — the text is shown instead.", "info");
      await new Promise((r) => setTimeout(r, 1200));
    } finally {
      setSpeaking(false);
      setOrb("ready");
    }
  }

  async function startRecording() {
    if (orb === "listening") {
      recorderRef.current?.stop();
      return;
    }
    setOrb("listening");
    setElapsed(0);
    streamEnd.current = Date.now();
    timerRef.current = setInterval(() => setElapsed((Date.now() - streamEnd.current) / 1000), 100);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        await handleAudio(blob);
      };
      recorderRef.current = rec;
      rec.start();
    } catch {
      // no microphone: fall through to the labelled demo line
      if (timerRef.current) clearInterval(timerRef.current);
      notify("Microphone unavailable — using the labelled demo utterance.", "warn");
      const line = DEMO_LINES[task?.currentStepId ?? "S4"];
      setOrb("processing");
      await new Promise((r) => setTimeout(r, 700));
      submitUtterance(task.id, line.text, { simulated: true, latencyMs: 700 });
      setOrb("ready");
    }
  }

  async function handleAudio(blob: Blob) {
    if (!task) return;
    setOrb("processing");
    const t0 = performance.now();
    if (liveApi && blob.size > 0) {
      const res = await sttRequest(blob, lang, "codemix");
      if (res.transcript.trim()) {
        submitUtterance(task.id, res.transcript, {
          simulated: res.mode !== "live",
          latencyMs: Math.round(performance.now() - t0),
        });
        setOrb("ready");
        return;
      }
      setOrb("unclear");
      notify("Live transcription returned nothing. The copilot will not invent words.", "warn");
      setTimeout(() => setOrb("ready"), 2200);
      return;
    }
    // demo pipeline: use the scripted utterance for this step, clearly labelled
    const line = DEMO_LINES[task.currentStepId];
    await new Promise((r) => setTimeout(r, 550));
    if (!line) {
      setOrb("unclear");
      setTimeout(() => setOrb("ready"), 1800);
      return;
    }
    submitUtterance(task.id, line.text, { simulated: true, latencyMs: 550 });
    setOrb("ready");
  }

  function sendTyped() {
    if (!text.trim() || !task) return;
    submitUtterance(task.id, text.trim(), { simulated: false });
    setText("");
  }

  function jumpToEvidence(evidenceId: string) {
    setHighlight(evidenceId);
    setMobilePanel("intel");
    setTimeout(() => setHighlight(null), 2600);
  }

  async function runGuidedDemo() {
    if (!task) return;
    notify("Guided demo started — 4 stress conditions in ~8 seconds", "info");
    setCurrentStep(task.id, "S4");
    await sleep(500);
    pushStepPrompt("S4");
    await sleep(900);
    submitUtterance(task.id, DEMO_LINES.S4.text, { simulated: true, latencyMs: 610 });
    await sleep(1200);
    const shot = renderSyntheticPhoto("gauge", "blur", 78);
    addEvidence(task.id, {
      id: uid("E"),
      type: "photo",
      label: "Gauge / display reading (blurred capture)",
      stepId: "S4",
      capturedAt: nowISO(),
      dataUrl: shot.dataUrl,
      quality: shot.metrics.verdict,
      qualityMetrics: shot.metrics,
      service: "vision-ocr",
      version: 1,
      simulated: true,
      synth: { kind: "gauge", defect: "blur", reading: 78 },
    });
    await sleep(1100);
    submitUtterance(task.id, ESCALATION_LINE.text, { simulated: true, latencyMs: 480 });
    await sleep(600);
    notify("Demo complete: code-mixed speech, blurred image, contradiction, escalation", "ok");
  }

  if (!task) {
    return (
      <div className="py-16 text-center text-[13.5px] text-muted">
        Loading the synthetic task pack…
      </div>
    );
  }

  const stepPrompt = STEP_PROMPTS[task.currentStepId];
  const stepOutcomes = outcomes.filter((o) => o.stepId === task.currentStepId && o.result !== "pass");

  if(!step) return <Link href="/app/tasks">Return to tasks</Link>;
  const checks=requirements(task,step);
  const ready=checks.every(c=>c.done);
  const last=step.order===TASK_PACK.steps.length;
  return (
    <div className="guided-worker space-y-3">
      <small className="section-label">{task.synthetic?"Practice checklist":"Field checklist"} · Step {step.order} of {TASK_PACK.steps.length}</small>
      <h1>{lang==="hi-IN"?step.titleHi:step.title}</h1>
      <p>{lang==="hi-IN"?step.instructionHi:step.instruction}</p>
      {task.changeRequest?.stepId===step.id&&<p className="latest-note"><strong>Reviewer requested:</strong> {task.changeRequest.note}</p>}
      {checks.length>0&&<ul className="step-needs" aria-label="Step requirements">{checks.map((c,i)=><li key={i}><span aria-label={c.done?"Complete":"Needed"}>{c.done?"✓":"○"}</span>{c.label}</li>)}</ul>}
      {step.evidenceRequired.length>0&&<Button variant="secondary" onClick={()=>setCaptureOpen(true)}><Camera size={16}/>Capture evidence</Button>}
      <div className="space-y-3">
        <Card className="overflow-hidden">
          {task.messages.filter(m=>m.stepId===step.id).slice(-1).map(m=><p className="latest-note" key={m.id}>{m.text}</p>)}
          {/* composer */}
          <div className="border-t border-line bg-bg/60 px-3 py-2.5">
            <div className="flex items-center gap-3">
              <VoiceOrb
                state={orb}
                onPress={() => void startRecording()}
                elapsed={elapsed}
                lang={lang}
                disabled={orb === "processing"}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface p-1 elev-1 transition-colors focus-within:border-primary/50">
                  <Input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") sendTyped();
                    }}
                    placeholder={
                      lang === "hi-IN"
                        ? "या यहाँ लिखें… (टाइप करना हमेशा उपलब्ध है)"
                        : "Or type here… (text input is always available)"
                    }
                    aria-label="Type your observation"
                    className="h-8 border-0 bg-transparent px-2 text-[13px] focus-visible:outline-none"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={sendTyped}
                    disabled={!text.trim()}
                    aria-label="Send"
                    className="h-8 shrink-0 px-2.5"
                  >
                    <Send size={12} />
                  </Button>
                </div>
              </div>
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-faint">
              <Languages size={9} />
              <span>
                {liveApi
                  ? "Speak or type your observation."
                  : "Practice mode uses sample audio. You can also type a note."}
              </span>
              {stepOutcomes.length ? (
                <span className="ml-auto shrink-0 text-critical">{stepOutcomes.length} open in this step</span>
              ) : null}
            </div>
          </div>
        </Card>

        <details key={step.id}><summary>Check readings and resolve issues</summary>
          <IntelPanel
            task={task}
            lang={lang}
            onJump={jumpToEvidence}
            onConfirm={(id) => {
              confirmField(task.id, id);
              notify("Value confirmed by the worker", "ok");
            }}
            onReject={(id) => {
              rejectField(task.id, id);
              notify("Value cleared — the copilot will ask again, it will not guess", "warn");
            }}
            onResolve={(cid, eid) => {
              resolveConflict(task.id, cid, eid);
              notify("Contradiction resolved — both sources kept in the audit trail", "ok");
            }}
          />
        </details>
      </div>

      {/* highlighted evidence strip */}
      <AnimatePresence>
        {highlight ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="fixed bottom-20 left-1/2 z-40 w-[92%] max-w-md -translate-x-1/2 rounded-xl border border-primary/30 bg-surface p-2 shadow-pop lg:bottom-6"
          >
            <div className="flex items-center gap-2">
              <EvidencePeek task={task} evidenceId={highlight} />
              <button onClick={() => setHighlight(null)} className="ml-auto text-faint hover:text-fg" aria-label="Close">
                <X size={13} />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <CaptureDialog key={step.id}
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        stepId={task.currentStepId}
        onCapture={(ev: Evidence) => {
          addEvidence(task.id, ev);
          if (ev.quality !== "good" && ev.synth) {
            notify(`${ev.id} attached but unusable (${ev.quality}). Retake available in the Evidence Vault.`, "warn");
          } else {
            notify(`${ev.id} attached`, "ok");
          }
        }}
      />

      <div className="advance-step">{!ready&&<small>Finish the items marked ○ to continue.</small>}<button className="worker-button" disabled={!ready||orb==="processing"||orb==="listening"} onClick={()=>{
        completeStep(task.id,step.id);
        setText(""); setHighlight(null);
        if(last){router.push("/app/dossiers/"+task.id);return;}
        const next=TASK_PACK.steps.find(s=>s.order===step.order+1);
        if(next)pushStepPrompt(next.id);
      }}>{last?"Next: review report":"Next"} <ArrowRight size={16}/></button></div>
    </div>
  );
}

function EvidencePeek({ task, evidenceId }: { task: { evidence: Evidence[] }; evidenceId: string }) {
  const ev = task.evidence.find((e) => e.id === evidenceId || e.id.startsWith(evidenceId));
  if (!ev) {
    return <span className="text-[12px] text-muted">Evidence {evidenceId} not found in this task.</span>;
  }
  return (
    <>
      {ev.dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ev.dataUrl} alt={ev.label} className="h-11 w-14 rounded-md border border-line object-cover" />
      ) : (
        <div className="grid h-11 w-14 place-items-center rounded-md border border-line bg-bg text-faint">
          <MessageSquare size={14} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-medium text-fg">
          {ev.id} · {ev.label}
        </div>
        <div className="truncate text-[10.5px] text-faint">
          {ev.type} · quality {ev.quality} · {ev.service}
        </div>
        {ev.transcript ? (
          <div className="mt-0.5 line-clamp-2 text-[10.5px] italic text-muted">“{ev.transcript}”</div>
        ) : null}
      </div>
      <Link href="/app/evidence" className="shrink-0 text-[10.5px] font-medium text-primary hover:underline">
        open <ArrowRight size={9} className="inline" />
      </Link>
    </>
  );
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
