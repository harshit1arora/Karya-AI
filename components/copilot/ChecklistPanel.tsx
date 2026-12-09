"use client";

import { ChevronRight, Circle, Lock } from "lucide-react";
import { Badge, Progress } from "@/components/ui";
import { StepStatusIcon } from "@/components/common";
import { TASK_PACK } from "@/lib/taskpack";
import type { LangCode, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ChecklistPanel({
  task,
  lang,
  onSelect,
}: {
  task: Task;
  lang: LangCode;
  onSelect: (stepId: string) => void;
}) {
  const completed = TASK_PACK.steps.filter((s) => task.stepStatus[s.id] === "completed").length;
  const pctv = (completed / TASK_PACK.steps.length) * 100;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-3.5 py-3">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold uppercase tracking-wide text-faint">
            Guided checklist
          </span>
          <span className="font-mono text-[12px] text-muted">
            {completed}/{TASK_PACK.steps.length}
          </span>
        </div>
        <div className="mt-1.5">
          <Progress value={pctv} tone={pctv === 100 ? "success" : "primary"} height={4} />
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          <Badge tone="neutral">{TASK_PACK.version}</Badge>
          <Badge tone="saffron">synthetic pack</Badge>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin px-2 py-2">
        {TASK_PACK.steps.map((s) => {
          const status = task.stepStatus[s.id] ?? "not-started";
          const isCurrent = task.currentStepId === s.id;
          const locked = s.dependsOn.some((d) => task.stepStatus[d] !== "completed") && status === "not-started";
          return (
            <button
              key={s.id}
              onClick={() => onSelect(s.id)}
              className={cn(
                "mb-1 flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors",
                isCurrent ? "bg-primary-soft/70 ring-1 ring-primary/25" : "hover:bg-bg",
              )}
            >
              <div className="mt-0.5">
                <StepStatusIcon status={status} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "text-[12.5px] font-medium leading-snug",
                      isCurrent ? "text-primary" : "text-fg",
                    )}
                  >
                    {s.order}. {lang === "hi-IN" ? s.titleHi : s.title}
                  </span>
                  {locked ? <Lock size={9} className="shrink-0 text-faint" /> : null}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {s.evidenceRequired.map((r) => (
                    <span
                      key={r.label}
                      className="rounded border border-line px-1 py-[1px] text-[10px] uppercase tracking-wide text-faint"
                    >
                      {r.type}
                    </span>
                  ))}
                  {s.mandatory ? (
                    <span className="flex items-center gap-0.5 text-[10px] text-faint">
                      <Circle size={5} className="fill-current" /> required
                    </span>
                  ) : null}
                  {status !== "not-started" && status !== "completed" ? (
                    <span className="text-[10px] font-medium text-warning">{status.replace("-", " ")}</span>
                  ) : null}
                </div>
              </div>
              <ChevronRight size={11} className="mt-1 shrink-0 text-faint" />
            </button>
          );
        })}
      </div>

      <div className="border-t border-line px-3 py-2">
        <div className="text-[10.5px] leading-relaxed text-faint">
          The conversation is bound to the selected step. Open-ended chat is disabled by design.
        </div>
      </div>
    </div>
  );
}
