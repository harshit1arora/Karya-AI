"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarClock,
  CameraOff,
  ClipboardCheck,
  MapPin,
  PlayCircle,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip as RTooltip, XAxis } from "recharts";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Metric,
  Progress,
  Ring,
  SectionHeader,
  Skeleton,
  Stepper,
} from "@/components/ui";
import { EvidenceThumb, SyntheticChip, WorkflowChip } from "@/components/common";
import {
  evidenceCompleteness,
  evaluateRules,
  mandatoryFieldsComplete,
  reviewReadiness,
  ruleSummary,
} from "@/lib/rules";
import { TASK_PACK } from "@/lib/taskpack";
import { useAppStore } from "@/store/useAppStore";
import { fmtDate } from "@/lib/utils";

const GREETING: Record<string, string> = {
  "hi-IN": "नमस्ते",
  "en-IN": "Hello",
  "ta-IN": "வணக்கம்",
  "te-IN": "నమస్కారం",
  "bn-IN": "নমস্কার",
  "mr-IN": "नमस्कार",
};

export default function OverviewPage() {
  const tasks = useAppStore((s) => s.tasks);
  const lang = useAppStore((s) => s.voice.lang);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const setActiveTask = useAppStore((s) => s.setActiveTask);
  const setCurrentStep = useAppStore((s) => s.setCurrentStep);
  const online = useAppStore((s) => s.online);

  const active = tasks.find((t) => t.id === activeTaskId) ?? tasks[0];

  const stats = useMemo(() => {
    const inProgress = tasks.filter((t) =>
      ["In Progress", "Evidence Collection", "Validation", "Resolution"].includes(t.state),
    );
    const awaiting = tasks.filter((t) => t.state === "Expert Review");
    const missingEvidence = tasks.reduce((a, t) => {
      const ev = evidenceCompleteness(t);
      return a + (ev.total - ev.done);
    }, 0);
    const unresolved = tasks.reduce(
      (a, t) =>
        a +
        t.conflicts.filter((c) => !c.resolved).length +
        t.escalations.filter((e) => e.status === "open").length,
      0,
    );
    const blocking = tasks.reduce((a, t) => a + ruleSummary(evaluateRules(t)).blocking, 0);
    return { inProgress, awaiting, missingEvidence, unresolved, blocking };
  }, [tasks]);

  const chart = useMemo(
    () =>
      tasks.map((t) => {
        const ev = evidenceCompleteness(t);
        return {
          name: t.code.replace("KA-", ""),
          completeness: ev.pct,
          fill:
            ev.pct >= 90 ? "var(--success)" : ev.pct >= 60 ? "var(--saffron)" : "var(--critical)",
        };
      }),
    [tasks],
  );

  if (!tasks.length) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72" />
        <Card className="grid grid-cols-2 divide-x divide-line lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2 px-3.5 py-3">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-5 w-8" />
            </div>
          ))}
        </Card>
        <div className="grid gap-3 lg:grid-cols-[1.55fr_1fr]">
          <Card className="space-y-3 p-4">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-6 w-64" />
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-2 w-3/4" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-8 w-28" />
            </div>
          </Card>
          <Card className="space-y-3 p-4">
            <Skeleton className="h-3 w-24" />
            <div className="flex items-center gap-3">
              <Skeleton className="h-16 w-16 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-2 w-full" />
                <Skeleton className="h-2 w-2/3" />
              </div>
            </div>
          </Card>
        </div>
        <p className="text-center text-[12px] text-faint">
          Preparing the synthetic task pack and measuring evidence quality…
        </p>
      </div>
    );
  }

  const activeEv = active ? evidenceCompleteness(active) : { done: 0, total: 0, pct: 0 };
  const activeMf = active ? mandatoryFieldsComplete(active) : { done: 0, total: 0 };
  const activeRules = active
    ? ruleSummary(evaluateRules(active))
    : { blocking: 0, pass: 0, fail: 0, warn: 0, na: 0 };
  const activeStep = active ? TASK_PACK.steps.find((s) => s.id === active.currentStepId) : undefined;
  const readiness = active ? reviewReadiness(active) : 0;
  const activeFailures = active
    ? evaluateRules(active)
        .filter((o) => o.result === "fail")
        .slice(0, 3)
    : [];

  return (
    <div className="space-y-3.5">
      <SectionHeader
        eyebrow={`${fmtDate(new Date().toISOString())} · ${online ? "synced" : "offline queue active"}`}
        title={`${GREETING[lang] ?? "Hello"}, Ravi`}
        subtitle={`${stats.inProgress.length} task${stats.inProgress.length === 1 ? "" : "s"} in progress · ${stats.unresolved} open issue${stats.unresolved === 1 ? "" : "s"} across your assignments`}
        right={
          <>
            <SyntheticChip />
            <Link href="/app/tasks">
              <Button variant="primary" size="sm">
                <PlayCircle size={13} /> Start a task
              </Button>
            </Link>
          </>
        }
      />

      {/* metric strip */}
      <Card className="grid grid-cols-2 divide-line overflow-hidden sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
        <Metric
          label="In progress"
          value={stats.inProgress.length}
          hint="resumable at the exact step"
          icon={<ClipboardCheck size={13} />}
          tone="primary"
        />
        <Metric
          label="Awaiting review"
          value={stats.awaiting.length}
          hint="with a qualified reviewer"
          icon={<BadgeCheck size={13} />}
        />
        <Metric
          label="Missing evidence"
          value={stats.missingEvidence}
          hint="required items not captured"
          icon={<CameraOff size={13} />}
          tone="warning"
        />
        <Metric
          label="Unresolved"
          value={stats.unresolved}
          hint="conflicts + escalations"
          icon={<TriangleAlert size={13} />}
          tone={stats.unresolved ? "critical" : "success"}
        />
        <Metric
          label="Blocking rules"
          value={stats.blocking}
          hint="deterministic failures, all tasks"
          icon={<ShieldAlert size={13} />}
          tone={stats.blocking ? "critical" : "success"}
        />
      </Card>

      {/* continue + readiness */}
      {active ? (
        <div className="grid items-stretch gap-3 lg:grid-cols-[1.55fr_1fr]">
          <Card className="flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-gradient-to-r from-primary-soft/70 via-primary-soft/25 to-transparent px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-primary/60" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-primary" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">
                  Continue where you left off
                </span>
              </div>
              <WorkflowChip state={active.state} />
            </div>

            <div className="flex flex-1 flex-col p-4">
              <h2 className="text-[15.5px] font-semibold tracking-[-0.02em] text-fg">
                {active.code} · {active.title}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                <span className="flex items-center gap-1">
                  <MapPin size={10} /> {active.site}, {active.location}
                </span>
                <span className="flex items-center gap-1">
                  <CalendarClock size={10} /> due {fmtDate(active.dueAt)}
                </span>
                <Badge tone={active.priority === "high" ? "critical" : "neutral"}>{active.priority}</Badge>
              </div>

              <div className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-faint">
                    Checklist
                  </span>
                  <span className="text-[11px] text-faint">
                    step {activeStep?.order ?? 1} of {TASK_PACK.steps.length}
                  </span>
                </div>
                <Stepper
                  steps={TASK_PACK.steps.map((s) => ({ id: s.id, label: s.title }))}
                  currentIndex={(activeStep?.order ?? 1) - 1}
                  statuses={active.stepStatus}
                  onSelect={(id) => setCurrentStep(active.id, id)}
                />
              </div>

              <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-muted">Evidence completeness</span>
                    <span className="font-mono text-[11.5px] text-fg tnum">
                      {activeEv.done}/{activeEv.total}
                    </span>
                  </div>
                  <Progress value={activeEv.pct} tone={activeEv.pct >= 90 ? "success" : "saffron"} />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-muted">Mandatory fields</span>
                    <span className="font-mono text-[11.5px] text-fg tnum">
                      {activeMf.done}/{activeMf.total}
                    </span>
                  </div>
                  <Progress
                    value={activeMf.total ? (activeMf.done / activeMf.total) * 100 : 100}
                    tone={activeMf.done === activeMf.total ? "success" : "primary"}
                  />
                </div>
              </div>

              <div className="mt-3.5 rounded-lg border border-line bg-bg/70 px-3 py-2">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
                  Current step
                </div>
                <div className="mt-0.5 text-[13.5px] font-medium text-fg">
                  {activeStep?.order}. {lang === "hi-IN" ? activeStep?.titleHi : activeStep?.title}
                </div>
                <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                  {activeRules.blocking > 0
                    ? `${activeRules.blocking} blocking rule(s) — nothing is auto-corrected.`
                    : "All deterministic rules currently pass."}
                </div>
              </div>

              {activeFailures.length ? (
                <div className="mt-3.5 rounded-lg border border-critical/20 bg-critical-soft/50 px-3 py-2">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-critical">
                      Blocking now
                    </span>
                    <Link
                      href="/app/validation"
                      className="text-[10.5px] font-medium text-critical hover:underline"
                    >
                      all {activeRules.fail} →
                    </Link>
                  </div>
                  {activeFailures.map((f) => (
                    <div key={f.ruleId} className="flex items-start gap-1.5 py-[2px]">
                      <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-critical" />
                      <span className="min-w-0 text-[11px] leading-snug text-fg">
                        <span className="font-mono text-[10px] text-critical/80">{f.ruleId.split("/")[0]}</span>{" "}
                        {f.description}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="mt-auto flex flex-wrap gap-2 pt-3.5">
                <Link href="/app/copilot" onClick={() => setActiveTask(active.id)}>
                  <Button variant="primary" size="sm">
                    Resume with copilot <ArrowRight size={12} />
                  </Button>
                </Link>
                <Link href="/app/validation">
                  <Button variant="secondary" size="sm">
                    Open validation
                    {activeRules.blocking ? (
                      <span className="ml-1 rounded bg-critical/12 px-1 text-[10.5px] font-semibold text-critical tnum">
                        {activeRules.blocking}
                      </span>
                    ) : null}
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          <div className="space-y-3">
            <Card>
              <CardHeader title="Review readiness" subtitle="Not a safety approval" dense />
              <div className="flex items-center gap-4 px-4 py-3.5">
                <Ring value={readiness} size={72} stroke={7} tone={readiness > 85 ? "success" : readiness > 60 ? "saffron" : "critical"}>
                  <div>
                    <div className="text-[16px] font-semibold leading-none text-fg tnum">{readiness}%</div>
                    <div className="mt-0.5 text-[8px] uppercase tracking-wide text-faint">ready</div>
                  </div>
                </Ring>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {[
                    ["Mandatory fields", `${activeMf.done}/${activeMf.total}`, activeMf.done === activeMf.total],
                    ["Evidence", `${activeEv.done}/${activeEv.total}`, activeEv.pct >= 90],
                    ["Blocking rules", String(activeRules.blocking), activeRules.blocking === 0],
                  ].map(([label, value, ok]) => (
                    <div key={String(label)} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] text-muted">{label}</span>
                      <span
                        className={
                          ok
                            ? "font-mono text-[11.5px] font-medium text-success tnum"
                            : "font-mono text-[11.5px] font-medium text-critical tnum"
                        }
                      >
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader
                title="Latest evidence"
                dense
                right={
                  <Link
                    href="/app/evidence"
                    className="flex items-center gap-0.5 text-[11.5px] font-medium text-primary hover:underline"
                  >
                    vault <ArrowUpRight size={9} />
                  </Link>
                }
              />
              <div className="space-y-1 p-2">
                {active.evidence
                  .filter((e) => !e.supersededBy)
                  .slice(-4)
                  .reverse()
                  .map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-bg"
                    >
                      <EvidenceThumb dataUrl={e.dataUrl} quality={e.quality} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12px] font-medium text-fg">{e.label}</div>
                        <div className="truncate font-mono text-[10px] text-faint">
                          {e.id} · {e.type} · {e.quality}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {/* tasks + chart */}
      <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Assigned tasks"
            subtitle="Completeness and open issues before you open it"
            right={
              <Link href="/app/tasks">
                <Button size="sm" variant="ghost">
                  All tasks <ArrowRight size={11} />
                </Button>
              </Link>
            }
          />
          <div className="divide-y divide-line">
            {tasks.map((t) => {
              const ev = evidenceCompleteness(t);
              const rs = ruleSummary(evaluateRules(t));
              const openConf = t.conflicts.filter((c) => !c.resolved).length;
              return (
                <Link
                  key={t.id}
                  href="/app/copilot"
                  onClick={() => setActiveTask(t.id)}
                  className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-bg"
                >
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-soft font-mono text-[11px] font-bold text-primary tnum">
                    {t.code.split("-")[1]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13px] font-medium text-fg">{t.title}</span>
                      <WorkflowChip state={t.state} />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-faint">
                      <span>{t.site}</span>
                      <span>·</span>
                      <span className="tnum">evidence {ev.pct}%</span>
                      <span>·</span>
                      <span className={rs.blocking ? "text-critical" : "text-success"}>
                        {rs.blocking ? `${rs.blocking} blocking` : "rules pass"}
                      </span>
                      {openConf ? (
                        <>
                          <span>·</span>
                          <span className="text-critical">{openConf} conflict</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="hidden w-20 shrink-0 sm:block">
                    <Progress value={ev.pct} tone={ev.pct >= 90 ? "success" : "saffron"} height={3} />
                  </div>
                  <ArrowRight
                    size={12}
                    className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              );
            })}
          </div>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader
              title="Evidence completeness"
              subtitle="Per task · readiness is not a safety approval"
              icon={<Sparkles size={12} />}
              dense
            />
            <div className="h-[132px] px-2 py-1.5">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 6, right: 8, left: 8, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 9.5, fill: "var(--muted)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RTooltip
                    cursor={{ fill: "var(--line)", opacity: 0.4 }}
                    contentStyle={{
                      background: "var(--surface)",
                      border: "1px solid var(--line)",
                      borderRadius: 10,
                      fontSize: 11,
                      color: "var(--fg)",
                      boxShadow: "var(--shadow-2)",
                    }}
                    formatter={(v: number) => [`${v}%`, "completeness"]}
                  />
                  <Bar dataKey="completeness" radius={[4, 4, 2, 2]} maxBarSize={34}>
                    {chart.map((c, i) => (
                      <Cell key={i} fill={c.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Recently completed" dense />
            <div className="p-1.5">
              {tasks.filter((t) => ["Expert Review", "Reviewed"].includes(t.state)).length === 0 ? (
                <div className="px-2 py-3 text-[12px] text-faint">No dossiers yet.</div>
              ) : null}
              {tasks
                .filter((t) => ["Expert Review", "Reviewed"].includes(t.state))
                .map((t) => (
                  <Link
                    key={t.id}
                    href={`/app/dossiers/${t.id}`}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-bg"
                  >
                    <BadgeCheck
                      size={13}
                      className={t.state === "Reviewed" ? "text-success" : "text-saffron"}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-medium text-fg">{t.code}</div>
                      <div className="truncate text-[10.5px] text-faint">
                        {t.reviewer?.name ? `reviewed by ${t.reviewer.name}` : "awaiting reviewer"}
                      </div>
                    </div>
                    <ArrowRight size={11} className="text-faint" />
                  </Link>
                ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
