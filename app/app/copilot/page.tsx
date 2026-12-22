"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Camera,
  Check,
  Headphones,
  MessageSquare,
  Send,
  Square,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { IntelPanel } from "@/components/copilot/IntelPanel";
import { CaptureDialog } from "@/components/copilot/CaptureDialog";
import { VoiceOrb } from "@/components/copilot/VoiceOrb";
import { EVIDENCE_HI, useVoiceAgent } from "@/components/copilot/useVoiceAgent";
import { useAppStore } from "@/store/useAppStore";
import { TASK_PACK, getField } from "@/lib/taskpack";
import { LANGS } from "@/lib/i18n";
import { requirements } from "@/lib/step-requirements";
import { evaluateRules } from "@/lib/rules";
import { cn, fmtTime } from "@/lib/utils";
import type { Evidence, LangCode } from "@/lib/types";

function secs(ms?: number) {
  return typeof ms === "number" ? `${(ms / 1000).toFixed(1)}s` : "–";
}

export default function CopilotPage() {
  const router = useRouter();
  const tasks = useAppStore((s) => s.tasks);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const lang = useAppStore((s) => s.voice.lang);
  const setLang = useAppStore((s) => s.setLang);
  const liveApi = useAppStore((s) => s.liveApi);
  const completeStep = useAppStore((s) => s.completeStep);
  const addEvidence = useAppStore((s) => s.addEvidence);
  const confirmField = useAppStore((s) => s.confirmField);
  const rejectField = useAppStore((s) => s.rejectField);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const notify = useAppStore((s) => s.notify);

  const task = tasks.find((t) => t.id === activeTaskId) ?? tasks[0];
  const step = TASK_PACK.steps.find((s) => s.id === task?.currentStepId);
  const hi = lang === "hi-IN";

  const [text, setText] = useState("");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // advance to the next step (button or voice "aage"); returns whether it moved
  const advanceRef = useRef<() => boolean>(() => false);
  const agent = useVoiceAgent({
    taskId: task?.id ?? "",
    lang,
    liveApi,
    onAdvance: () => advanceRef.current(),
  });

  advanceRef.current = () => {
    const t = useAppStore.getState().tasks.find((x) => x.id === task?.id);
    const st = TASK_PACK.steps.find((s) => s.id === t?.currentStepId);
    if (!t || !st) return false;
    if (requirements(t, st).some((c) => !c.done)) return false;
    completeStep(t.id, st.id);
    setText("");
    setHighlight(null);
    if (st.order === TASK_PACK.steps.length) {
      agent.halt();
      router.push("/app/dossiers/" + t.id);
      return true;
    }
    const next = TASK_PACK.steps.find((s) => s.order === st.order + 1);
    if (next) void agent.promptStep(next.id);
    return true;
  };

  const stepMessages = useMemo(
    () =>
      task && step ? task.messages.filter((m) => m.stepId === step.id) : [],
    [task, step],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [stepMessages.length, agent.state]);

  const outcomes = useMemo(() => (task ? evaluateRules(task) : []), [task]);

  if (!task) {
    return (
      <div className="py-16 text-center text-[13.5px] text-muted">
        Loading your checklist…
      </div>
    );
  }
  if (!step) return <Link href="/app/tasks">Return to tasks</Link>;
  if (task.state === "Expert Review" || task.state === "Reviewed")
    return (
      <Link href={"/app/dossiers/" + task.id}>
        This task was submitted. View report
      </Link>
    );
  const checks = requirements(task, step);
  const ready = checks.every((c) => c.done);
  const last = step.order === TASK_PACK.steps.length;
  const stepOutcomes = outcomes.filter(
    (o) => o.stepId === step.id && o.result !== "pass",
  );
  const busy = agent.state === "listening" || agent.state === "processing";
  const hasPrompt = stepMessages.some((m) => m.kind === "prompt");

  function talk() {
    // first tap on a fresh step: speak its instruction, then listen
    if (!hasPrompt && agent.state === "ready")
      void agent.promptStep(step!.id, { listenAfter: true });
    else agent.press();
  }

  function sendTyped() {
    const v = text.trim();
    if (!v) return;
    setText("");
    void agent.sendText(v);
  }

  return (
    <div className="guided-worker space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <small className="section-label">
          {task.synthetic ? "Practice checklist" : "Field checklist"} · Step{" "}
          {step.order} of {TASK_PACK.steps.length}
        </small>
        <span
          className={cn(
            "ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
            liveApi
              ? "border-success/40 text-success"
              : "border-warning/40 text-warning",
          )}
          title={
            liveApi
              ? "Sarvam saaras:v4 · sarvam-105b · bulbul:v3"
              : "No API key: labelled demo pipeline"
          }
        >
          <Zap size={10} /> {liveApi ? "Sarvam AI live" : "Demo pipeline"}
        </span>
      </div>
      <h1>{hi ? step.titleHi : step.title}</h1>
      <p>{hi ? step.instructionHi : step.instruction}</p>
      {task.changeRequest?.stepId === step.id && (
        <p className="latest-note">
          <strong>Reviewer requested:</strong> {task.changeRequest.note}
        </p>
      )}
      {checks.length > 0 && (
        <ul className="step-needs" aria-label="Step requirements">
          {checks.map((c, i) => (
            <li key={i}>
              <span aria-label={c.done ? "Complete" : "Needed"}>
                {c.done ? "✓" : "○"}
              </span>
              {hi
                ? (getField(
                    step.fieldIds.find(
                      (id) => getField(id)?.label === c.label,
                    ) ?? "",
                  )?.labelHi ??
                  EVIDENCE_HI[c.label] ??
                  (c.label.startsWith("Resolve")
                    ? "विरोधाभासी रीडिंग सुलझाएँ"
                    : c.label))
                : c.label}
            </li>
          ))}
        </ul>
      )}
      {step.evidenceRequired.length > 0 && (
        <Button variant="secondary" onClick={() => setCaptureOpen(true)}>
          <Camera size={16} />
          {hi ? "फोटो / दस्तावेज़ लें" : "Capture evidence"}
        </Button>
      )}

      <Card className="overflow-hidden">
        {/* conversation for this step */}
        <div
          ref={scrollRef}
          className="max-h-[340px] space-y-2 overflow-y-auto px-3 py-3"
          aria-live="polite"
        >
          {stepMessages.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-muted">
              {hi
                ? "नीचे माइक दबाइए। मैं इस चरण का निर्देश बोलूँगा और फिर आपकी बात सुनूँगा।"
                : "Tap the mic below. I'll read this step out and then listen to you."}
            </p>
          ) : (
            stepMessages.slice(-12).map((m) => (
              <div
                key={m.id}
                className={cn(
                  "flex",
                  m.role === "worker" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3 py-2 text-[13.5px] leading-relaxed",
                    m.role === "worker"
                      ? "rounded-br-md bg-primary text-primary-fg"
                      : m.kind === "escalation"
                        ? "rounded-bl-md border border-critical/40 bg-critical-soft text-fg"
                        : m.kind === "warning"
                          ? "rounded-bl-md border border-warning/40 bg-warning-soft text-fg"
                          : "rounded-bl-md border border-line bg-surface text-fg",
                  )}
                >
                  <div>{m.text}</div>
                  <div
                    className={cn(
                      "mt-1 flex items-center gap-2 text-[10px]",
                      m.role === "worker" ? "text-primary-fg/75" : "text-faint",
                    )}
                  >
                    <span>{fmtTime(m.at)}</span>
                    {m.role === "worker" && m.simulated ? (
                      <span>· demo line</span>
                    ) : null}
                    {m.role === "copilot" ? (
                      <button
                        className="inline-flex items-center gap-0.5 hover:text-fg"
                        onClick={() => void agent.replay(m.text, m.lang)}
                        aria-label="Play this message"
                      >
                        <Volume2 size={10} /> {hi ? "सुनें" : "play"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))
          )}
          {agent.state === "processing" && agent.heard ? (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary/60 px-3 py-2 text-[13.5px] text-primary-fg">
                {agent.heard}
              </div>
            </div>
          ) : null}
        </div>

        {/* read-back confirmation */}
        <AnimatePresence>
          {agent.pending.length > 0 && agent.state !== "processing" ? (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-wrap items-center gap-2 border-t border-line bg-primary/5 px-3 py-2"
            >
              <span className="text-[12.5px] text-fg">
                {hi ? "पुष्टि करें:" : "Confirm:"}{" "}
                <strong>
                  {agent.pending
                    .map(
                      (p) =>
                        `${(hi ? getField(p.fieldId)?.labelHi : getField(p.fieldId)?.label) ?? p.fieldId} ${p.value === "true" ? (hi ? "हाँ" : "yes") : p.value}${p.unit && p.value !== "true" ? ` ${p.unit}` : ""}`,
                    )
                    .join(" · ")}
                </strong>
              </span>
              <span className="ml-auto flex gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void agent.answerPending(true)}
                >
                  <Check size={13} /> {hi ? "हाँ, सही" : "Yes"}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void agent.answerPending(false)}
                >
                  <X size={13} /> {hi ? "नहीं" : "No"}
                </Button>
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* voice dock */}
        <div className="border-t border-line bg-bg/60 px-3 py-3">
          <div className="flex items-center gap-3">
            <VoiceOrb
              state={agent.state}
              onPress={talk}
              lang={lang}
              level={agent.level}
              disabled={agent.state === "processing"}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface p-1 elev-1 focus-within:border-primary/50">
                <Input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendTyped();
                  }}
                  placeholder={hi ? "या यहाँ लिखें…" : "Or type here…"}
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
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
                  <input
                    type="checkbox"
                    className="accent-[var(--primary)]"
                    checked={agent.handsFree}
                    onChange={(e) => agent.setHandsFree(e.target.checked)}
                  />
                  <Headphones size={12} />{" "}
                  {hi ? "हैंड्स-फ़्री बातचीत" : "Hands-free conversation"}
                </label>
                <select
                  value={lang}
                  onChange={(e) => {
                    agent.halt();
                    setLang(e.target.value as LangCode);
                  }}
                  aria-label="Copilot language"
                  className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[11px] text-fg"
                >
                  {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.native} · {l.label}
                    </option>
                  ))}
                </select>
                {agent.state !== "ready" ? (
                  <button
                    onClick={agent.halt}
                    className="inline-flex items-center gap-1 text-muted hover:text-critical"
                  >
                    <Square size={10} /> {hi ? "रोकें" : "Stop"}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-faint">
            <span
              className={cn(
                agent.state === "interrupted" && "text-critical",
                agent.state === "unclear" && "text-warning",
              )}
            >
              {agent.status ||
                (hi
                  ? "हिंदी, अंग्रेज़ी, हिंग्लिश या अपनी भाषा में बोलिए।"
                  : "Speak in Hindi, English, Hinglish or your own language.")}
            </span>
            {agent.metrics.sttMs ||
            agent.metrics.understandMs ||
            agent.metrics.ttsMs ? (
              <span
                className="ml-auto font-mono tnum"
                title={agent.metrics.engine}
              >
                STT {secs(agent.metrics.sttMs)} · AI{" "}
                {secs(agent.metrics.understandMs)} · voice{" "}
                {secs(agent.metrics.ttsMs)}
              </span>
            ) : null}
            {stepOutcomes.length ? (
              <span className="shrink-0 text-critical">
                {stepOutcomes.length} open in this step
              </span>
            ) : null}
          </div>
        </div>
      </Card>

      <details key={"intel-" + step.id}>
        <summary>
          {hi
            ? "रीडिंग जाँचें और समस्याएँ सुलझाएँ"
            : "Check readings and resolve issues"}
        </summary>
        <IntelPanel
          task={task}
          lang={lang}
          onJump={(id) => {
            setHighlight(id);
            setTimeout(() => setHighlight(null), 2600);
          }}
          onConfirm={(id) => {
            confirmField(task.id, id);
            notify("Value confirmed by the worker", "ok");
          }}
          onReject={(id) => {
            rejectField(task.id, id);
            notify(
              "Value cleared — the copilot will ask again, it will not guess",
              "warn",
            );
          }}
          onResolve={(cid, eid) => {
            resolveConflict(task.id, cid, eid);
            notify(
              "Contradiction resolved — both sources kept in the audit trail",
              "ok",
            );
          }}
        />
      </details>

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
              <button
                onClick={() => setHighlight(null)}
                className="ml-auto text-faint hover:text-fg"
                aria-label="Close"
              >
                <X size={13} />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <CaptureDialog
        key={"capture-" + step.id}
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        stepId={task.currentStepId}
        onCapture={(ev: Evidence) => {
          addEvidence(task.id, ev);
          if (ev.quality !== "good") {
            notify(
              `${ev.id} attached but unusable (${ev.quality}). Please retake.`,
              "warn",
            );
          } else {
            notify(`${ev.id} attached`, "ok");
          }
        }}
      />

      <div className="advance-step">
        {!ready && (
          <small>
            {hi
              ? "आगे बढ़ने के लिए ○ वाले काम पूरे करें।"
              : "Finish the items marked ○ to continue."}
          </small>
        )}
        <button
          className="worker-button"
          disabled={!ready || busy}
          onClick={() => advanceRef.current()}
        >
          {last
            ? hi
              ? "आगे: रिपोर्ट देखें"
              : "Next: review report"
            : hi
              ? "आगे"
              : "Next"}{" "}
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

function EvidencePeek({
  task,
  evidenceId,
}: {
  task: { evidence: Evidence[] };
  evidenceId: string;
}) {
  const ev = task.evidence.find(
    (e) => e.id === evidenceId || e.id.startsWith(evidenceId),
  );
  if (!ev)
    return (
      <span className="text-[12px] text-muted">
        Evidence {evidenceId} not found in this task.
      </span>
    );
  return (
    <>
      {ev.dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={ev.dataUrl}
          alt={ev.label}
          className="h-11 w-14 rounded-md border border-line object-cover"
        />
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
          <div className="mt-0.5 line-clamp-2 text-[10.5px] italic text-muted">
            “{ev.transcript}”
          </div>
        ) : null}
      </div>
      <Link
        href="/app/evidence"
        className="shrink-0 text-[10.5px] font-medium text-primary hover:underline"
      >
        open <ArrowRight size={9} className="inline" />
      </Link>
    </>
  );
}
