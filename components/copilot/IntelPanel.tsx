"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CheckCheck,
  FileWarning,
  Link2,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { Badge, Button, Tabs } from "@/components/ui";
import { ConfidenceMeter, FieldStateBadge, QualityBadge } from "@/components/common";
import { TASK_PACK, getField } from "@/lib/taskpack";
import { evaluateRules, ruleSummary } from "@/lib/rules";
import type { LangCode, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

export function IntelPanel({
  task,
  lang,
  onJump,
  onConfirm,
  onReject,
  onResolve,
}: {
  task: Task;
  lang: LangCode;
  onJump: (evidenceId: string) => void;
  onConfirm: (fieldId: string) => void;
  onReject: (fieldId: string) => void;
  onResolve: (conflictId: string, evidenceId: string) => void;
}) {
  const [tab, setTab] = useState("fields");
  const step = TASK_PACK.steps.find((s) => s.id === task.currentStepId);
  const outcomes = useMemo(() => evaluateRules(task), [task]);
  const summary = ruleSummary(outcomes);
  const stepOutcomes = outcomes.filter((o) => o.stepId === task.currentStepId);

  const stepFieldIds = step?.fieldIds ?? [];
  const otherFields = TASK_PACK.fields.filter((f) => !stepFieldIds.includes(f.id) && task.fields[f.id]?.value != null);
  const fields = TASK_PACK.fields.filter((f) => stepFieldIds.includes(f.id));

  const openConflicts = task.conflicts.filter((c) => !c.resolved);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
        <span className="text-[12px] font-semibold uppercase tracking-wide text-faint">
          Live evidence &amp; validation
        </span>
        <Badge tone={summary.blocking ? "critical" : "success"}>{summary.blocking} blocking</Badge>
      </div>

      <div className="border-b border-line px-2 py-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "fields", label: "Fields", count: fields.length },
            { id: "issues", label: "Issues", count: openConflicts.length + stepOutcomes.filter((o) => o.result === "fail").length },
            { id: "rules", label: "Rules", count: outcomes.length },
          ]}
        />
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin">
        {tab === "fields" ? (
          <div className="divide-y divide-line">
            {fields.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12.5px] text-faint">
                This step records evidence only — no fields to extract.
              </div>
            ) : null}
            {fields.map((spec) => {
              const v = task.fields[spec.id];
              const has = v && v.value !== null && v.value !== "";
              return (
                <div key={spec.id} className="px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-fg">
                        {lang === "hi-IN" ? spec.labelHi : spec.label}
                        {spec.required ? <span className="ml-1 text-critical">*</span> : null}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span
                          className={cn(
                            "font-mono text-[13px] font-semibold",
                            has ? "text-fg" : "text-faint",
                          )}
                        >
                          {has ? (String(v.value) === "true" ? "yes" : String(v.value) === "false" ? "no" : String(v.value)) : "null"}
                        </span>
                        {has && spec.unit ? <span className="text-[11.5px] text-muted">{spec.unit}</span> : null}
                        <FieldStateBadge state={v?.state ?? "missing"} />
                      </div>
                    </div>
                    {has && v.evidenceId ? (
                      <button
                        onClick={() => onJump(v.evidenceId!.replace("voice:", ""))}
                        className="flex shrink-0 items-center gap-0.5 rounded border border-line px-1 py-0.5 text-[10.5px] text-muted hover:border-primary/40 hover:text-primary"
                        title="Open the exact supporting evidence"
                      >
                        <Link2 size={9} /> {v.evidenceId.replace("voice:", "").slice(0, 10)}
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] uppercase tracking-wide text-faint">
                        {v?.sourceKind ?? spec.sourceKind}
                      </span>
                      <ConfidenceMeter value={v?.confidence ?? null} />
                    </div>
                    {has && v.state !== "confirmed" && spec.sourceKind !== "calculated" ? (
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[11px]"
                          onClick={() => onConfirm(spec.id)}
                          title="Confirm this value"
                        >
                          <CheckCheck size={10} /> confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[11px] text-critical"
                          onClick={() => onReject(spec.id)}
                          title="Reject and re-ask — the value is cleared, never guessed"
                        >
                          <X size={10} /> wrong
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {v?.transcript ? (
                    <div className="mt-1.5 rounded-md border border-line bg-bg px-2 py-1">
                      <div className="text-[10px] uppercase tracking-wide text-faint">original transcript</div>
                      <div className="mt-0.5 text-[11.5px] leading-snug text-muted">“{v.transcript}”</div>
                    </div>
                  ) : null}
                  {v?.alternates?.length ? (
                    <div className="mt-1.5 rounded-md border border-critical/30 bg-critical-soft px-2 py-1">
                      <div className="text-[10.5px] font-semibold text-critical">conflicting source</div>
                      {v.alternates.map((a) => (
                        <div key={a.evidenceId} className="text-[11.5px] text-critical">
                          {a.value}
                          {a.unit} from {a.evidenceId}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {otherFields.length ? (
              <div className="px-3 py-2">
                <div className="mb-1 text-[10.5px] uppercase tracking-wide text-faint">
                  Recorded in earlier steps
                </div>
                {otherFields.map((f) => (
                  <div key={f.id} className="flex items-center justify-between py-0.5 text-[11.5px]">
                    <span className="text-muted">{lang === "hi-IN" ? f.labelHi : f.label}</span>
                    <span className="font-mono text-fg">
                      {String(task.fields[f.id].value)} {f.unit ?? ""}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === "issues" ? (
          <div className="divide-y divide-line">
            {openConflicts.length === 0 && stepOutcomes.filter((o) => o.result === "fail").length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-3 py-8 text-center">
                <CheckCheck size={18} className="text-success" />
                <div className="text-[12.5px] font-medium text-fg">Nothing open in this step</div>
                <div className="text-[11.5px] text-faint">All deterministic checks pass here.</div>
              </div>
            ) : null}

            {openConflicts.map((c) => {
              const spec = getField(c.fieldId);
              return (
                <div key={c.id} className="px-3 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <TriangleAlert size={12} className="text-critical" />
                    <span className="text-[12.5px] font-semibold text-fg">
                      {lang === "hi-IN" ? spec?.labelHi : spec?.label}
                    </span>
                    <Badge tone="critical">contradiction</Badge>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {c.values.map((v) => (
                      <button
                        key={v.evidenceId}
                        onClick={() => onResolve(c.id, v.evidenceId)}
                        className="flex w-full items-center justify-between rounded-md border border-line bg-surface px-2 py-1.5 text-left hover:border-primary/40"
                      >
                        <span className="font-mono text-[12.5px] font-semibold text-fg">
                          {v.value} {v.unit ?? ""}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-muted">
                          {v.evidenceId}
                          <ArrowUpRight size={10} />
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 text-[10.5px] leading-snug text-faint">
                    Tap the value you trust. Both sources stay in the audit trail.
                  </div>
                </div>
              );
            })}

            {stepOutcomes
              .filter((o) => o.result === "fail")
              .map((o) => (
                <div key={o.ruleId} className="px-3 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <FileWarning size={12} className="text-critical" />
                    <span className="font-mono text-[11px] text-faint">{o.ruleId}</span>
                    <Badge tone="critical">fail</Badge>
                  </div>
                  <div className="mt-1 text-[12px] font-medium text-fg">{o.description}</div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{o.reason}</div>
                  <div className="mt-1 rounded-md bg-bg px-2 py-1 text-[11px] text-fg">
                    <span className="font-semibold">Next: </span>
                    {o.resolution}
                  </div>
                </div>
              ))}
          </div>
        ) : null}

        {tab === "rules" ? (
          <div className="divide-y divide-line">
            {outcomes.map((o) => (
              <div key={o.ruleId} className="flex items-start gap-2 px-3 py-2">
                <span
                  className={cn(
                    "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                    o.result === "pass"
                      ? "bg-success"
                      : o.result === "fail"
                        ? "bg-critical"
                        : o.result === "warn"
                          ? "bg-warning"
                          : "bg-faint",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10.5px] text-faint">{o.ruleId}</span>
                    <Badge tone="neutral">{o.kind}</Badge>
                  </div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-fg">{o.description}</div>
                  {o.result !== "pass" ? (
                    <div className="mt-0.5 text-[10.5px] leading-snug text-muted">{o.reason}</div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="border-t border-line bg-bg px-3 py-2">
        <div className="flex items-start gap-1.5">
          <Sparkles size={11} className="mt-0.5 shrink-0 text-primary" />
          <div className="text-[11px] leading-relaxed text-muted">
            {openConflicts.length
              ? "Recommended: resolve the contradiction before moving on. The copilot will not choose for you."
              : summary.blocking
                ? "Recommended: fix the failing rule for this step, then re-run validation."
                : "Recommended: confirm the flagged values, then complete the step."}
          </div>
        </div>
        {task.escalations.some((e) => e.status === "open") ? (
          <div className="mt-1.5 flex items-center gap-1.5 rounded-md border border-saffron/40 bg-saffron-soft px-2 py-1">
            <ShieldAlert size={10} className="text-[#9a3412] dark:text-saffron" />
            <span className="text-[10.5px] font-medium text-[#9a3412] dark:text-saffron">
              {task.escalations.filter((e) => e.status === "open").length} escalation open — outside copilot authority
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
