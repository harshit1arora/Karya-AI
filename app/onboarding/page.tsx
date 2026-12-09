"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Camera,
  Check,
  CheckCircle2,
  Contrast,
  Languages,
  Mic,
  ScanText,
  Type,
  Volume2,
  Zap,
} from "lucide-react";
import { Badge, Button, Card, Switch } from "@/components/ui";
import { LANGS } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";

const STEPS = ["Language", "Accessibility", "Devices"] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const voice = useAppStore((s) => s.voice);
  const setVoice = useAppStore((s) => s.setVoice);
  const setLang = useAppStore((s) => s.setLang);
  const notify = useAppStore((s) => s.notify);
  const [step, setStep] = useState(0);
  const [micState, setMicState] = useState<"idle" | "checking" | "ok" | "denied">("idle");
  const [camState, setCamState] = useState<"idle" | "checking" | "ok" | "denied">("idle");
  const [micError, setMicError] = useState<string>("");

  async function checkMic() {
    setMicState("checking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicState("ok");
      setMicError("");
    } catch (e) {
      setMicState("denied");
      setMicError(
        e instanceof Error
          ? `${e.name}: ${e.message}. Allow microphone access in the browser address bar, then try again.`
          : "Microphone unavailable.",
      );
    }
  }

  async function checkCam() {
    setCamState("checking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      stream.getTracks().forEach((t) => t.stop());
      setCamState("ok");
    } catch {
      setCamState("denied");
    }
  }

  return (
    <div className="min-h-screen bg-bg">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-50" />
      <div className="relative mx-auto max-w-3xl px-4 py-10">
        <div className="mb-6 flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-fg">
            <span className="text-[13px] font-bold">का</span>
          </div>
          <span className="text-[13px] font-semibold text-fg">
            KAARYA <span className="text-primary">AI</span>
          </span>
          <Badge tone="neutral" className="ml-2">
            Worker onboarding
          </Badge>
        </div>

        <div className="mb-5 flex items-center gap-2">
          {STEPS.map((s, i) => (
            <div key={s} className="flex flex-1 items-center gap-2">
              <div
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold",
                  i < step
                    ? "bg-success text-white"
                    : i === step
                      ? "bg-primary text-primary-fg"
                      : "border border-line-strong bg-surface text-faint",
                )}
              >
                {i < step ? <Check size={12} /> : i + 1}
              </div>
              <span
                className={cn(
                  "hidden text-[13px] font-medium sm:block",
                  i === step ? "text-fg" : "text-faint",
                )}
              >
                {s}
              </span>
              {i < STEPS.length - 1 ? <div className="h-px flex-1 bg-line" /> : null}
            </div>
          ))}
        </div>

        <Card className="overflow-hidden">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22 }}
            className="p-5"
          >
            {step === 0 ? (
              <>
                <div className="flex items-center gap-2">
                  <Languages size={16} className="text-primary" />
                  <h1 className="text-[16px] font-semibold text-fg">Choose your language</h1>
                </div>
                <p className="mt-1 text-[13.5px] text-muted">
                  You can change this at any time without losing task progress.
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {LANGS.map((l) => {
                    const on = voice.lang === l.code;
                    return (
                      <button
                        key={l.code}
                        disabled={!l.configured}
                        onClick={() => setLang(l.code)}
                        className={cn(
                          "flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors",
                          on
                            ? "border-primary bg-primary-soft"
                            : "border-line bg-surface hover:border-line-strong",
                          !l.configured && "cursor-not-allowed opacity-55",
                        )}
                      >
                        <div>
                          <div className="text-[14px] font-medium text-fg">{l.native}</div>
                          <div className="text-[11.5px] text-muted">{l.label}</div>
                        </div>
                        {on ? (
                          <CheckCircle2 size={16} className="text-primary" />
                        ) : l.configured ? (
                          <span className="text-[11px] text-faint">available</span>
                        ) : (
                          <Badge tone="neutral">not configured</Badge>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <div className="flex items-center gap-2">
                  <ScanText size={16} className="text-primary" />
                  <h1 className="text-[16px] font-semibold text-fg">Accessibility preferences</h1>
                </div>
                <p className="mt-1 text-[13.5px] text-muted">
                  Built for a noisy site, one hand and bright sunlight — not just a desk demo.
                </p>
                <div className="mt-4 space-y-1">
                  {[
                    { k: "voiceFirst" as const, icon: <Mic size={14} />, t: "Voice-first mode", b: "Every action can be done by speaking." },
                    { k: "spokenInstructions" as const, icon: <Volume2 size={14} />, t: "Read instructions aloud", b: "Each checklist step is spoken before it is shown." },
                    { k: "largeText" as const, icon: <Type size={14} />, t: "Large text", b: "Bigger base font for glare and gloves." },
                    { k: "highContrast" as const, icon: <Contrast size={14} />, t: "High contrast", b: "Stronger borders and text for outdoor use." },
                    { k: "reducedMotion" as const, icon: <Zap size={14} />, t: "Reduced motion", b: "Removes animation and transitions." },
                    { k: "lowBandwidth" as const, icon: <AudioLines size={14} />, t: "Low-bandwidth mode", b: "Skips thumbnails and defers uploads until Wi-Fi." },
                  ].map((row) => (
                    <div key={row.k} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2">
                      <span className="text-muted">{row.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium text-fg">{row.t}</div>
                        <div className="text-[12px] text-muted">{row.b}</div>
                      </div>
                      <Switch
                        checked={voice[row.k]}
                        onChange={(v) => setVoice({ [row.k]: v })}
                        label={row.t}
                      />
                    </div>
                  ))}
                  <div className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2">
                    <span className="text-muted">
                      <Type size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium text-fg">Text input alternative</div>
                      <div className="text-[12px] text-muted">
                        Always available — typing is never blocked when voice fails.
                      </div>
                    </div>
                    <Badge tone="success">always on</Badge>
                  </div>
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div className="flex items-center gap-2">
                  <Camera size={16} className="text-primary" />
                  <h1 className="text-[16px] font-semibold text-fg">Microphone and camera</h1>
                </div>
                <p className="mt-1 text-[13.5px] text-muted">
                  Check both now. The demo still runs without them — you can type notes and use the
                  pre-captured synthetic evidence.
                </p>
                <div className="mt-4 space-y-2">
                  <div className="rounded-xl border border-line bg-surface p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Mic size={14} className="text-muted" />
                        <span className="text-[13.5px] font-medium text-fg">Microphone</span>
                        {micState === "ok" ? <Badge tone="success">ready</Badge> : null}
                        {micState === "denied" ? <Badge tone="critical">blocked</Badge> : null}
                      </div>
                      <Button size="sm" onClick={checkMic} disabled={micState === "checking"}>
                        {micState === "checking" ? "Checking…" : micState === "ok" ? "Re-check" : "Test microphone"}
                      </Button>
                    </div>
                    {micError ? (
                      <p className="mt-2 rounded-lg bg-critical-soft px-2 py-1.5 text-[12px] leading-relaxed text-critical">
                        {micError}
                      </p>
                    ) : null}
                  </div>
                  <div className="rounded-xl border border-line bg-surface p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Camera size={14} className="text-muted" />
                        <span className="text-[13.5px] font-medium text-fg">Camera</span>
                        {camState === "ok" ? <Badge tone="success">ready</Badge> : null}
                        {camState === "denied" ? <Badge tone="warning">unavailable</Badge> : null}
                      </div>
                      <Button size="sm" onClick={checkCam} disabled={camState === "checking"}>
                        {camState === "checking" ? "Checking…" : camState === "ok" ? "Re-check" : "Test camera"}
                      </Button>
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </motion.div>

          <div className="flex items-center justify-between border-t border-line bg-bg px-5 py-3">
            <Button
              variant="ghost"
              onClick={() => (step === 0 ? router.push("/") : setStep(step - 1))}
            >
              <ArrowLeft size={14} /> Back
            </Button>
            <div className="flex items-center gap-2">
              <span className="hidden text-[12px] text-faint sm:block">
                {step + 1} of {STEPS.length}
              </span>
              {step < STEPS.length - 1 ? (
                <Button variant="primary" onClick={() => setStep(step + 1)}>
                  Continue <ArrowRight size={14} />
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => {
                    notify("Preferences saved — welcome to KAARYA AI", "ok");
                    router.push("/app");
                  }}
                >
                  Enter workspace <ArrowRight size={14} />
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
