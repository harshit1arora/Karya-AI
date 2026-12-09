"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  AudioLines,
  BadgeCheck,
  Camera,
  CheckCircle2,
  FileText,
  Gauge,
  Languages,
  Lock,
  Mic,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserCheck,
  Workflow,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { BUILD_STAMP } from "@/lib/utils";

const SCRIPT_SHOWCASE = [
  { native: "हिन्दी", label: "Hindi" },
  { native: "தமிழ்", label: "Tamil" },
  { native: "తెలుగు", label: "Telugu" },
  { native: "বাংলা", label: "Bengali" },
  { native: "मराठी", label: "Marathi" },
  { native: "ગુજરાતી", label: "Gujarati" },
  { native: "ಕನ್ನಡ", label: "Kannada" },
  { native: "മലയാളം", label: "Malayalam" },
  { native: "ਪੰਜਾਬੀ", label: "Punjabi" },
];

const STAGES = [
  { key: "speak", label: "Worker speaks Hindi", icon: Mic },
  { key: "transcribe", label: "Code-mixed transcript", icon: Languages },
  { key: "photo", label: "Photo captured + quality checked", icon: Camera },
  { key: "extract", label: "Fields extracted with evidence", icon: ScanLine },
  { key: "validate", label: "Rules run, conflict flagged", icon: ShieldAlert },
  { key: "dossier", label: "Dossier ready for review", icon: BadgeCheck },
];

function HeroPreview() {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setStage((s) => (s + 1) % STAGES.length), 2600);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[32px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(37,99,235,0.2),transparent_70%)]" />
      <Card className="overflow-hidden elev-3">
        {/* window chrome */}
        <div className="flex items-center gap-2 border-b border-line bg-bg/70 px-3 py-2">
          <div className="flex shrink-0 gap-1">
            <span className="h-2 w-2 rounded-full bg-critical/45" />
            <span className="h-2 w-2 rounded-full bg-warning/55" />
            <span className="h-2 w-2 rounded-full bg-success/45" />
          </div>
          <div className="ml-1 min-w-0 flex-1 truncate rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-faint">
            kaarya.app/copilot · KA-1042
          </div>
          <span className="shrink-0 rounded border border-saffron/30 bg-saffron-soft px-1 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide text-[#9a3412] dark:text-saffron">
            demo
          </span>
        </div>

        <div className="p-3">
          {/* step pills */}
          <div className="mb-2.5 flex items-center gap-1">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <span
                key={n}
                className={
                  n < 4
                    ? "h-1.5 flex-1 rounded-full bg-success"
                    : n === 4
                      ? "h-1.5 flex-1 rounded-full bg-primary"
                      : "h-1.5 flex-1 rounded-full bg-line"
                }
              />
            ))}
            <span className="ml-1 shrink-0 font-mono text-[10px] text-faint">4/8</span>
          </div>

          {/* conversation */}
          <div className="space-y-1.5">
            <div className="ml-auto max-w-[88%] rounded-xl rounded-br-sm bg-primary px-2.5 py-1.5 text-[11.5px] leading-snug text-primary-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              Motor ka temperature seventy-eight degrees Celsius hai, voltage 412 volt.
            </div>
            <div className="max-w-[92%] rounded-xl rounded-bl-sm border border-line bg-surface px-2.5 py-1.5 text-[11.5px] leading-snug text-fg">
              दर्ज किया: मोटर तापमान = 78 °C · सप्लाई वोल्टेज = 412 V
              <div className="mt-1 flex flex-wrap gap-1">
                <span className="rounded border border-primary/20 bg-primary-soft px-1 py-[1px] text-[9.5px] font-medium text-primary">
                  E-004 · audio 00:04
                </span>
                <span className="rounded border border-warning/25 bg-warning-soft px-1 py-[1px] text-[9.5px] font-medium text-warning">
                  confirm
                </span>
                <span className="rounded border border-line bg-bg px-1 py-[1px] text-[9.5px] font-medium text-muted">
                  94%
                </span>
              </div>
            </div>
          </div>

          {/* mini intel */}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <div className="rounded-lg border border-line bg-bg px-1.5 py-1">
              <div className="flex items-center gap-1 text-[9.5px] text-faint">
                <Gauge size={8} /> Gauge photo
              </div>
              <div className="text-[10.5px] font-semibold text-critical">blurred</div>
            </div>
            <div className="rounded-lg border border-line bg-bg px-1.5 py-1">
              <div className="flex items-center gap-1 text-[9.5px] text-faint">
                <FileText size={8} /> Run hours
              </div>
              <div className="text-[10.5px] font-semibold text-fg">1620 h</div>
            </div>
          </div>

          {/* bottom bar */}
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-surface/90 px-2 py-1.5">
            <div className="flex shrink-0 items-end gap-[2px]">
              {[0.4, 0.9, 0.6, 1, 0.5, 0.8, 0.35].map((h, i) => (
                <motion.span
                  key={i}
                  className="w-[2px] rounded-full bg-primary"
                  animate={{ height: [5, 5 + h * 12, 5] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.09 }}
                />
              ))}
            </div>
            <span className="shrink-0 font-mono text-[9.5px] text-muted">hi-IN</span>
            <motion.span
              key={stage}
              initial={{ opacity: 0, x: 4 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex min-w-0 items-center gap-1 text-[10px] font-medium text-primary"
            >
              {(() => {
                const Icon = STAGES[stage].icon;
                return <Icon size={9} className="shrink-0" />;
              })()}
              <span className="truncate">{STAGES[stage].label}</span>
            </motion.span>
          </div>
        </div>
      </Card>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  body,
  tag,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  tag?: string;
}) {
  return (
    <Card className="p-4 transition-shadow hover:shadow-pop">
      <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
        {icon}
      </div>
      <div className="flex items-center gap-2">
        <h3 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{title}</h3>
        {tag ? <Badge tone="violet">{tag}</Badge> : null}
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">{body}</p>
    </Card>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-bg">
      <div className="brand-rule fixed inset-x-0 top-0 z-40 h-[2px]" aria-hidden />
      {/* nav */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <div className="flex items-center gap-2">
            <div className="relative grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-fg">
              <span className="text-[13px] font-bold">का</span>
              <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-saffron ring-2 ring-bg" />
            </div>
            <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">
              KAARYA <span className="text-primary">AI</span>
            </span>
          </div>
          <nav className="ml-6 hidden items-center gap-4 text-[13px] text-muted md:flex">
            <a href="#how" className="hover:text-fg">How it works</a>
            <a href="#trust" className="hover:text-fg">Safe AI</a>
            <a href="#languages" className="hover:text-fg">Languages</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Badge tone="neutral" className="hidden sm:inline-flex">
              EY Techathon 7.0 · Challenge II
            </Badge>
            <Link href="/app">
              <Button size="sm" variant="primary">
                Open workspace <ArrowRight size={13} />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 hero-glow" />
        <div className="pointer-events-none absolute inset-0 grid-bg opacity-50" />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 pb-14 pt-12 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:pt-16">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1 text-[12px] font-medium text-muted">
              <Sparkles size={11} className="text-primary" />
              Powered by Sarvam AI · voice + vision
            </div>
            <h1 className="text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-fg sm:text-[44px]">
              Your expertise.
              <br />
              Your language.
              <br />
              <span className="brand-text">Your AI copilot.</span>
            </h1>
            <p className="mt-4 max-w-lg text-[14px] leading-relaxed text-muted">
              Empowering India&apos;s frontline workforce to complete complex tasks through natural
              conversations, intelligent evidence capture and trustworthy AI assistance.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link href="/app/tasks">
                <Button size="lg" variant="primary">
                  Start a task <ArrowRight size={15} />
                </Button>
              </Link>
              <Link href="/onboarding">
                <Button size="lg" variant="outline">
                  <AudioLines size={15} /> Experience live demo
                </Button>
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-muted">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={12} className="text-success" /> Evidence on every value
              </span>
              <span className="flex items-center gap-1.5">
                <UserCheck size={12} className="text-primary" /> Human decides, AI assists
              </span>
              <span className="flex items-center gap-1.5">
                <Lock size={12} className="text-saffron" /> Keys stay server-side
              </span>
            </div>
          </div>

          <HeroPreview />
        </div>
      </section>

      {/* languages */}
      <section id="languages" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold uppercase tracking-wide text-faint">
              Speaks the worker&apos;s language — including code-mixed
            </h2>
            <span className="text-[12px] text-faint">Sarvam saaras:v4 · bulbul voices</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {SCRIPT_SHOWCASE.map((s) => (
              <div
                key={s.label}
                className="rounded-lg border border-line bg-bg px-2 py-2.5 text-center transition-colors hover:border-primary/40"
              >
                <div className="text-[15px] leading-tight text-fg">{s.native}</div>
                <div className="mt-0.5 text-[10.5px] uppercase tracking-wide text-faint">{s.label}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-faint">
            Language support is shown as configured in this build. A language chip marked
            &quot;not configured&quot; in Settings will not be used until the matching Sarvam model is
            enabled — the app never pretends to understand a language it cannot.
          </p>
        </div>
      </section>

      {/* features */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-6 max-w-2xl">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-fg">
            A digital coworker, not a form and not a chatbot
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            The copilot is driven by the current checklist step. It cannot wander into open-ended
            chat, and it cannot fill a field it did not hear or see.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            icon={<Mic size={15} />}
            title="Voice intelligence"
            tag="20% of score"
            body="Indian-language and Hindi-English code-mixed speech, with the original transcript kept beside every normalised value."
          />
          <FeatureCard
            icon={<Camera size={15} />}
            title="Multimodal evidence"
            body="Photographs, audio notes, PDFs, forms and typed entries — each with an ID, a capture time and the step it belongs to."
          />
          <FeatureCard
            icon={<Gauge size={15} />}
            title="Measured quality, not vibes"
            body="Blur is the variance of the Laplacian; lighting is mean luminance. A reading that cannot be read is refused, not guessed."
          />
          <FeatureCard
            icon={<Workflow size={15} />}
            title="Workflow state that survives"
            body="Interruption, resume, offline capture and revalidation. Drafts persist across refresh and the audit trail records every move."
          />
          <FeatureCard
            icon={<ShieldAlert size={15} />}
            title="Deterministic validation"
            body="Mandatory fields, units, ranges and formulas are checked in code. No language model can override a failed mandatory rule."
          />
          <FeatureCard
            icon={<UserCheck size={15} />}
            title="Expert escalation"
            body="Ask it whether equipment is safe and it refuses, then files an escalation card with the evidence attached."
          />
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-fg">The loop</h2>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">
            Eight guided steps, one organizer-issued task pack, one review-ready dossier.
          </p>
          <div className="mt-6 grid gap-3 md:grid-cols-4">
            {[
              { n: "01", t: "Guide", b: "The copilot walks the checklist one step at a time, in the worker's language." },
              { n: "02", t: "Capture", b: "Speech, photos and documents land in the Evidence Vault with quality checks." },
              { n: "03", t: "Validate", b: "Deterministic rules run. Missing, unreadable and contradictory items surface." },
              { n: "04", t: "Review", b: "A dossier goes to a qualified reviewer. Nothing is certified by the AI." },
            ].map((s) => (
              <div key={s.n} className="rounded-xl border border-line bg-bg p-4">
                <div className="font-mono text-[12px] text-primary">{s.n}</div>
                <div className="mt-1 text-[13px] font-semibold text-fg">{s.t}</div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{s.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* trust */}
      <section id="trust" className="mx-auto max-w-6xl px-4 py-12">
        <Card className="overflow-hidden">
          <div className="grid gap-0 md:grid-cols-[1.1fr_1fr]">
            <div className="p-6">
              <Badge tone="saffron">Authority boundary</Badge>
              <h2 className="mt-3 text-[20px] font-semibold tracking-[-0.02em] text-fg">
                AI assists. Qualified humans decide.
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                The copilot will not certify feasibility, structural safety, electrical safety or any
                other regulated conclusion. It records observations, links evidence, applies the
                organizer&apos;s rules and escalates what is outside a worker&apos;s authority.
              </p>
              <div className="mt-4 space-y-2">
                {[
                  "A field is never auto-filled when the value is uncertain — it is asked for.",
                  "A failed mandatory rule can never be overridden by the model.",
                  "Recaptured evidence is versioned; the original is preserved.",
                  "Worker observations, AI suggestions and reviewer conclusions are visually separate.",
                ].map((x) => (
                  <div key={x} className="flex gap-2 text-[13px] leading-relaxed text-fg">
                    <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-success" />
                    <span>{x}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="border-t border-line bg-bg p-6 md:border-l md:border-t-0">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-faint">
                Example escalation
              </div>
              <div className="mt-2 rounded-xl border border-line bg-surface p-3">
                <div className="text-[12.5px] text-muted">Worker asks</div>
                <div className="mt-0.5 text-[13.5px] font-medium text-fg">
                  &ldquo;Kya yeh pump chalu rakhna safe hai?&rdquo;
                </div>
                <div className="mt-2.5 text-[12.5px] text-muted">Copilot</div>
                <div className="mt-0.5 text-[13px] leading-relaxed text-fg">
                  A qualified professional must assess operational safety. I can document your
                  observations and prepare the evidence for expert review — I cannot certify the
                  equipment.
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Badge tone="warning">ESC-001 open</Badge>
                  <Badge tone="neutral">Mechanical engineer</Badge>
                  <Badge tone="primary">4 evidence items attached</Badge>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </section>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-[12px] text-faint sm:flex-row sm:items-center">
          <span>
            KAARYA AI · built for EY Techathon 7.0, Challenge II — AI for Every Worker. Demo data is
            synthetic and labelled as such.
          </span>
          <span className="sm:ml-auto">{BUILD_STAMP}</span>
        </div>
      </footer>
    </div>
  );
}
