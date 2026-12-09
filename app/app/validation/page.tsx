"use client";

import { useMemo, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  ChevronDown,
  Info,
  Scale,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, Dialog, Metric, Progress, Ring, Tabs } from "@/components/ui";
import { RuleResultBadge, SyntheticChip } from "@/components/common";
import { evaluateRules, ruleSummary } from "@/lib/rules";
import { TASK_PACK } from "@/lib/taskpack";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import type { RuleKind } from "@/lib/types";

const KIND_LABEL: Record<RuleKind, string> = {
  mandatory: "Mandatory field",
  evidence: "Required evidence",
  datatype: "Data type",
  unit: "Unit consistency",
  range: "Range / advisory",
  calculation: "Calculation",
  contradiction: "Contradiction",
  dependency: "Checklist dependency",
  authority: "Authority boundary",
};

export default function ValidationPage() {
  const tasks = useAppStore((s) => s.tasks);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const resolveConflict = useAppStore((s) => s.resolveConflict);
  const notify = useAppStore((s) => s.notify);
  const task = tasks.find((t) => t.id === activeTaskId) ?? tasks[0];

  const [tab, setTab] = useState("all");
  const [calcOpen, setCalcOpen] = useState(false);

  const outcomes = useMemo(() => (task ? evaluateRules(task) : []), [task]);
  const summary = ruleSummary(outcomes);
  const filtered = outcomes.filter((o) => tab === "all" || o.result === tab);

  const calcFields = TASK_PACK.fields.filter((f) => f.sourceKind === "calculated");
  const openConflicts = task?.conflicts.filter((c) => !c.resolved) ?? [];

  if (!task) return <div className="py-16 text-center text-[13.5px] text-muted">Loading…</div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Validation centre</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {task.code} · deterministic checks in code. A failed mandatory rule can never be overridden by
            the model.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SyntheticChip />
          <Button size="sm" variant="secondary" onClick={() => setCalcOpen(true)}>
            <Calculator size={12} /> Calculation breakdown
          </Button>
        </div>
      </div>

      {(() => {
        const total = Math.max(1, outcomes.length);
        const passRate = Math.round((summary.pass / total) * 100);
        const seg = [
          { key: "pass", n: summary.pass, cls: "bg-success", label: "pass", tone: "text-success" },
          { key: "warn", n: summary.warn, cls: "bg-warning", label: "warn", tone: "text-warning" },
          { key: "fail", n: summary.fail, cls: "bg-critical", label: "fail", tone: "text-critical" },
          { key: "na", n: summary.na, cls: "bg-line-strong", label: "n/a", tone: "text-faint" },
        ];
        return (
          <Card className="overflow-hidden">
            <div className="grid gap-0 lg:grid-cols-[auto_1fr_auto]">
              <div className="flex items-center gap-3.5 px-4 py-3">
                <Ring
                  value={passRate}
                  size={60}
                  stroke={6}
                  tone={summary.blocking ? "saffron" : "success"}
                >
                  <div>
                    <div className="text-[13.5px] font-semibold leading-none text-fg tnum">{passRate}%</div>
                    <div className="mt-0.5 text-[7.5px] uppercase tracking-wide text-faint">pass</div>
                  </div>
                </Ring>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-faint">
                    Rule outcomes
                  </div>
                  <div className="mt-0.5 text-[13px] font-semibold tracking-[-0.01em] text-fg">
                    {outcomes.length} deterministic checks
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-muted">
                    {summary.blocking
                      ? `${summary.blocking} blocking · nothing is auto-corrected`
                      : "nothing blocking · dossier can be marked ready"}
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-center gap-1.5 border-t border-line px-4 py-3 lg:border-l lg:border-t-0">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-line/70">
                  {seg.map((x) =>
                    x.n ? (
                      <div
                        key={x.key}
                        className={cn(x.cls, "h-full transition-[width] duration-700")}
                        style={{ width: `${(x.n / total) * 100}%` }}
                        title={`${x.label}: ${x.n}`}
                      />
                    ) : null,
                  )}
                </div>
                <div className="flex flex-wrap gap-x-3.5 gap-y-1">
                  {seg.map((x) => (
                    <span key={x.key} className="flex items-center gap-1 text-[11px]">
                      <span className={cn("h-1.5 w-1.5 rounded-full", x.cls)} />
                      <span className="text-muted">{x.label}</span>
                      <span className={cn("font-mono font-medium tnum", x.tone)}>{x.n}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="border-t border-line lg:border-l lg:border-t-0">
                <Metric
                  label="Blocking"
                  value={summary.blocking}
                  hint="dossier cannot be marked ready"
                  tone={summary.blocking ? "critical" : "success"}
                  icon={<ShieldAlert size={13} />}
                />
              </div>
            </div>
          </Card>
        );
      })()}

      <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader
            title="Rule results"
            subtitle={`${outcomes.length} deterministic checks · every rule reports its inputs and the evidence it used`}
            right={
              <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: "all", label: "All" },
                  { id: "fail", label: "Fail" },
                  { id: "warn", label: "Warn" },
                  { id: "pass", label: "Pass" },
                ]}
              />
            }
          />
          <div className="divide-y divide-line">
            {filtered.map((o) => (
              <div key={o.ruleId} className="px-3.5 py-2.5">
                <div className="flex items-start gap-2">
                  <div className="mt-0.5">
                    {o.result === "pass" ? (
                      <CheckCircle2 size={13} className="text-success" />
                    ) : o.result === "fail" ? (
                      <XCircle size={13} className="text-critical" />
                    ) : o.result === "warn" ? (
                      <TriangleAlert size={13} className="text-warning" />
                    ) : (
                      <Info size={13} className="text-faint" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10.5px] text-faint">{o.ruleId}</span>
                      <Badge tone="neutral">{KIND_LABEL[o.kind]}</Badge>
                      <RuleResultBadge result={o.result} />
                      {o.stepId ? <Badge tone="neutral">{o.stepId}</Badge> : null}
                    </div>
                    <div className="mt-1 text-[12.5px] font-medium leading-snug text-fg">{o.description}</div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{o.reason}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
                        inputs: {o.inputs}
                      </span>
                      {o.evidenceIds.length ? (
                        <span className="rounded bg-primary-soft px-1.5 py-0.5 font-mono text-[10.5px] text-primary">
                          evidence: {o.evidenceIds.join(", ")}
                        </span>
                      ) : null}
                    </div>
                    {o.result !== "pass" && o.resolution !== "—" ? (
                      <div className="mt-1 rounded-md border border-line bg-bg px-2 py-1 text-[11px] text-fg">
                        <span className="font-semibold">Resolution: </span>
                        {o.resolution}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader
              title="Contradictions"
              subtitle="Both sources are preserved until a human resolves them"
              icon={<Scale size={13} />}
              right={<Badge tone={openConflicts.length ? "critical" : "success"}>{openConflicts.length} open</Badge>}
            />
            <div className="divide-y divide-line">
              {!openConflicts.length ? (
                <div className="px-3.5 py-6 text-center text-[12.5px] text-faint">
                  No contradictions outstanding.
                </div>
              ) : null}
              {openConflicts.map((c) => {
                const spec = TASK_PACK.fields.find((f) => f.id === c.fieldId);
                return (
                  <div key={c.id} className="px-3.5 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <TriangleAlert size={12} className="text-critical" />
                      <span className="text-[12.5px] font-semibold text-fg">{spec?.label ?? c.fieldId}</span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {c.values.map((v) => (
                        <button
                          key={v.evidenceId}
                          onClick={() => {
                            resolveConflict(task.id, c.id, v.evidenceId);
                            notify("Contradiction resolved — both sources kept", "ok");
                          }}
                          className="rounded-lg border border-line bg-surface px-2 py-1.5 text-left hover:border-primary/50"
                        >
                          <div className="font-mono text-[13px] font-semibold text-fg">
                            {String(v.value)} {v.unit ?? ""}
                          </div>
                          <div className="text-[10.5px] text-muted">{v.evidenceId}</div>
                          <div className="mt-1 text-[10px] font-medium text-primary">accept this</div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="Authority boundary" icon={<ShieldCheck size={13} />} />
            <div className="space-y-1.5 p-3">
              {TASK_PACK.authorityBoundaries.map((b) => (
                <div key={b} className="flex gap-1.5 text-[11.5px] leading-snug text-muted">
                  <ShieldAlert size={10} className="mt-0.5 shrink-0 text-saffron" />
                  <span>{b}</span>
                </div>
              ))}
              <div className="mt-2 rounded-lg border border-line bg-bg px-2 py-1.5 text-[11px] leading-snug text-fg">
                {task.escalations.filter((e) => e.status === "open").length} open escalation(s) — the dossier
                ships flagged, never answered by the copilot.
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Rule coverage" subtitle="10 rule families, all deterministic" />
            <div className="space-y-1.5 p-3">
              {Object.entries(KIND_LABEL).map(([kind, label]) => {
                const n = outcomes.filter((o) => o.kind === kind).length;
                return (
                  <div key={kind} className="flex items-center gap-2">
                    <span className="w-[104px] shrink-0 text-[11px] text-muted">{label}</span>
                    <Progress value={(n / Math.max(1, outcomes.length)) * 100} height={3} tone={n ? "primary" : "neutral"} />
                    <span className="w-4 shrink-0 text-right font-mono text-[10.5px] text-faint">{n}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      <Dialog open={calcOpen} onClose={() => setCalcOpen(false)} title="Calculation breakdown" wide>
        <div className="space-y-3">
          {calcFields.map((f) => {
            const stored = task.fields[f.id]?.value;
            return (
              <div key={f.id} className="rounded-lg border border-line p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-fg">{f.label}</span>
                  <span className="font-mono text-[13.5px] font-semibold text-primary">
                    {stored === null || stored === undefined ? "null" : `${String(stored)} ${f.unit ?? ""}`}
                  </span>
                </div>
                <div className="mt-1 rounded bg-bg px-2 py-1 font-mono text-[11.5px] text-fg">
                  {f.formula?.expression}
                </div>
                <div className="mt-1 text-[11.5px] leading-snug text-muted">{f.formula?.description}</div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {f.formula?.inputs.map((i) => {
                    const v = task.fields[i];
                    return (
                      <span key={i} className="rounded border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
                        {i} = {v?.value === null || v?.value === undefined ? "null" : String(v.value)}
                        {v?.unit ?? ""}
                      </span>
                    );
                  })}
                </div>
                {stored === null || stored === undefined ? (
                  <div className="mt-1.5 flex items-center gap-1 text-[11px] text-warning">
                    <TriangleAlert size={9} /> Inputs missing — the result is withheld, not guessed.
                  </div>
                ) : null}
              </div>
            );
          })}
          <p className="text-[11.5px] leading-relaxed text-muted">
            Formulas come from the task pack. The UI recomputes them on every change and the validation rule
            R-06 fails if a stored value disagrees with the recomputation.
          </p>
        </div>
      </Dialog>
    </div>
  );
}
