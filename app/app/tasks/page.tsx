"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  MapPin,
  PlayCircle,
  Search,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Progress } from "@/components/ui";
import { SyntheticChip, WorkflowChip } from "@/components/common";
import { evidenceCompleteness, evaluateRules, ruleSummary } from "@/lib/rules";
import { TASK_PACK } from "@/lib/taskpack";
import { useAppStore } from "@/store/useAppStore";
import { fmtDate, pct } from "@/lib/utils";

export default function TasksPage() {
  const tasks = useAppStore((s) => s.tasks);
  const setActiveTask = useAppStore((s) => s.setActiveTask);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      const matchesQ =
        !q ||
        `${t.code} ${t.title} ${t.site} ${t.location}`.toLowerCase().includes(q.toLowerCase());
      const matchesF =
        filter === "all" ||
        (filter === "open" && !["Reviewed", "Expert Review"].includes(t.state)) ||
        (filter === "review" && t.state === "Expert Review") ||
        (filter === "done" && t.state === "Reviewed");
      return matchesQ && matchesF;
    });
  }, [tasks, q, filter]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">My tasks</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Organizer-issued task pack · {TASK_PACK.title} · {TASK_PACK.version}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SyntheticChip />
          <div className="relative">
            <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-faint" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tasks…"
              className="h-8 w-[180px] pl-7 text-[13px]"
              aria-label="Search tasks"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {[
          { id: "all", label: "All", n: tasks.length },
          { id: "open", label: "Open", n: tasks.filter((t) => !["Reviewed", "Expert Review"].includes(t.state)).length },
          { id: "review", label: "Awaiting review", n: tasks.filter((t) => t.state === "Expert Review").length },
          { id: "done", label: "Reviewed", n: tasks.filter((t) => t.state === "Reviewed").length },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={
              filter === f.id
                ? "rounded-lg border border-primary bg-primary-soft px-2.5 py-1 text-[12.5px] font-medium text-primary"
                : "rounded-lg border border-line bg-surface px-2.5 py-1 text-[12.5px] font-medium text-muted hover:text-fg"
            }
          >
            {f.label} <span className="text-faint">{f.n}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((t) => {
          const ev = evidenceCompleteness(t);
          const rs = ruleSummary(evaluateRules(t));
          const conflicts = t.conflicts.filter((c) => !c.resolved).length;
          const escalations = t.escalations.filter((e) => e.status === "open").length;
          const step = TASK_PACK.steps.find((s) => s.id === t.currentStepId);
          return (
            <Card key={t.id} className="flex flex-col overflow-hidden">
              <div className="flex items-start justify-between gap-2 border-b border-line px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11.5px] text-faint">{t.code}</span>
                    <Badge tone={t.priority === "high" ? "critical" : t.priority === "low" ? "neutral" : "primary"}>
                      {t.priority}
                    </Badge>
                  </div>
                  <div className="mt-0.5 truncate text-[13px] font-semibold text-fg">{t.title}</div>
                </div>
                <WorkflowChip state={t.state} />
              </div>

              <div className="flex-1 space-y-2.5 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted">
                  <span className="flex items-center gap-1">
                    <MapPin size={10} /> {t.site}
                  </span>
                  <span className="flex items-center gap-1">
                    <CalendarClock size={10} /> {fmtDate(t.dueAt)}
                  </span>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-muted">Checklist</span>
                    <span className="font-mono text-fg">
                      step {step?.order ?? 1}/{TASK_PACK.steps.length}
                    </span>
                  </div>
                  <Progress
                    value={((step?.order ?? 1) - 1) / TASK_PACK.steps.length * 100}
                    height={4}
                    tone="primary"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-muted">Evidence completeness</span>
                    <span className="font-mono text-fg">{ev.pct}%</span>
                  </div>
                  <Progress value={ev.pct} height={4} tone={ev.pct >= 90 ? "success" : "saffron"} />
                </div>

                <div className="flex flex-wrap gap-1">
                  {rs.blocking ? (
                    <Badge tone="critical">
                      <TriangleAlert size={9} /> {rs.blocking} rule fail
                    </Badge>
                  ) : (
                    <Badge tone="success">rules pass</Badge>
                  )}
                  {conflicts ? <Badge tone="critical">{conflicts} conflict</Badge> : null}
                  {escalations ? (
                    <Badge tone="saffron">
                      <ShieldAlert size={9} /> {escalations} escalation
                    </Badge>
                  ) : null}
                  <Badge tone="neutral">{t.evidence.length} evidence</Badge>
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-line bg-bg px-3 py-2">
                <span className="text-[11px] text-faint">readiness {pct(Math.max(0, 100 - rs.blocking * 12))}</span>
                <Link href="/app/copilot" className="ml-auto" onClick={() => setActiveTask(t.id)}>
                  <Button size="sm" variant="primary">
                    <PlayCircle size={12} />
                    {t.state === "Assigned" ? "Start" : "Continue"}
                    <ArrowRight size={11} />
                  </Button>
                </Link>
              </div>
            </Card>
          );
        })}
      </div>

      {!filtered.length ? (
        <Card className="p-6">
          <EmptyState
            title="No tasks match"
            body="Clear the search or pick a different filter. In a real deployment tasks arrive from the organizer's assignment API."
            action={
              <Button size="sm" variant="secondary" onClick={() => { setQ(""); setFilter("all"); }}>
                Reset filters
              </Button>
            }
          />
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Task pack contract"
          subtitle="The UI renders from this schema — a real organizer pack replaces it without a redesign"
        />
        <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Steps", TASK_PACK.steps.length],
            ["Fields", TASK_PACK.fields.length],
            ["Validation rules", 10],
            ["Calculations", TASK_PACK.calculations.length],
            ["Authority boundaries", TASK_PACK.authorityBoundaries.length],
            ["Escalation triggers", TASK_PACK.escalationTriggers.length],
            ["Evidence requirements", TASK_PACK.steps.reduce((a, s) => a + s.evidenceRequired.length, 0)],
            ["Pack version", TASK_PACK.version],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-lg border border-line bg-bg px-2.5 py-2">
              <div className="text-[11px] uppercase tracking-wide text-faint">{k}</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold text-fg">{String(v)}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
