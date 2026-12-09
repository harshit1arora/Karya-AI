"use client";

import { useMemo, useState } from "react";
import { Download, History, Search, UserCog } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, Select } from "@/components/ui";
import { SyntheticChip } from "@/components/common";
import { useAppStore } from "@/store/useAppStore";
import { fmtDateTime } from "@/lib/utils";
import { cn } from "@/lib/utils";

export default function AuditPage() {
  const tasks = useAppStore((s) => s.tasks);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const notify = useAppStore((s) => s.notify);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("all");

  const task = tasks.find((t) => t.id === activeTaskId) ?? tasks[0];

  const events = useMemo(() => {
    const source =
      scope === "all" ? tasks.flatMap((t) => t.audit.map((a) => ({ ...a, taskCode: t.code }))) : (task?.audit ?? []).map((a) => ({ ...a, taskCode: task.code }));
    return source
      .filter((e) => {
        if (!q) return true;
        const hay = `${e.actor} ${e.action} ${e.detail ?? ""} ${e.taskCode} ${e.ruleId ?? ""}`.toLowerCase();
        return hay.includes(q.toLowerCase());
      })
      .slice()
      .sort((a, b) => b.at.localeCompare(a.at));
  }, [tasks, task, q, scope]);

  function exportAudit() {
    const blob = new Blob([JSON.stringify(events, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kaarya-audit-trail.json";
    a.click();
    URL.revokeObjectURL(url);
    notify("Audit trail exported", "ok");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Audit trail</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Every meaningful action, with actor, state transition and the evidence or rule involved.
            Nothing is overwritten.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SyntheticChip />
          <Button size="sm" variant="secondary" onClick={exportAudit}>
            <Download size={12} /> Export JSON
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-faint" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search actor, action, evidence id…"
            className="h-8 w-[260px] pl-7 text-[13px]"
            aria-label="Search audit events"
          />
        </div>
        <Select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Scope">
          <option value="all">All tasks ({tasks.length})</option>
          <option value="active">This task only</option>
        </Select>
        <span className="text-[11.5px] text-faint">{events.length} events</span>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Timeline" icon={<History size={13} />} subtitle="Newest first" />
          <div className="max-h-[560px] overflow-y-auto scroll-thin">
            {events.map((e, i) => (
              <div key={e.id + i} className="relative flex gap-2.5 border-b border-line/60 px-3.5 py-2 last:border-0">
                <div className="relative mt-1">
                  <span
                    className={cn(
                      "block h-1.5 w-1.5 rounded-full",
                      e.role === "worker"
                        ? "bg-primary"
                        : e.role === "reviewer"
                          ? "bg-success"
                          : e.role === "system"
                            ? "bg-faint"
                            : "bg-warning",
                    )}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12.5px] font-medium text-fg">{e.action}</span>
                    <Badge tone="neutral">{e.taskCode}</Badge>
                    <Badge tone={e.role === "reviewer" ? "success" : e.role === "system" ? "neutral" : "primary"}>
                      {e.actor}
                    </Badge>
                    {e.humanConfirmation ? <Badge tone="success">human confirmed</Badge> : null}
                  </div>
                  {e.detail ? <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{e.detail}</div> : null}
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] text-faint">
                    <span className="font-mono">{fmtDateTime(e.at)}</span>
                    {e.from || e.to ? (
                      <span className="font-mono">
                        {e.from ?? "?"} → {e.to ?? "?"}
                      </span>
                    ) : null}
                    {e.evidenceId ? <span className="font-mono">evidence {e.evidenceId}</span> : null}
                    {e.ruleId ? <span className="font-mono">rule {e.ruleId}</span> : null}
                    {e.modelVersion ? <span>{e.modelVersion}</span> : null}
                  </div>
                </div>
              </div>
            ))}
            {!events.length ? (
              <div className="px-3.5 py-8 text-center text-[12.5px] text-faint">No events match.</div>
            ) : null}
          </div>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader title="Workflow state machine" icon={<UserCog size={13} />} subtitle={task?.code} />
            <div className="space-y-1 p-3">
              {[
                "Assigned",
                "In Progress",
                "Evidence Collection",
                "Validation",
                "Resolution",
                "Dossier Preparation",
                "Expert Review",
                "Reviewed",
              ].map((s, i) => {
                const current = task?.state === s;
                const passed = task ? ["Assigned", "In Progress", "Evidence Collection", "Validation", "Resolution", "Dossier Preparation", "Expert Review", "Reviewed"].indexOf(task.state) >= i : false;
                return (
                  <div key={s} className="flex items-center gap-2">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        current ? "bg-primary ring-2 ring-primary/25" : passed ? "bg-success" : "bg-line-strong",
                      )}
                    />
                    <span className={cn("text-[11.5px]", current ? "font-semibold text-fg" : passed ? "text-muted" : "text-faint")}>
                      {s}
                    </span>
                    {current ? <Badge tone="primary">current</Badge> : null}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="What is recorded" />
            <div className="space-y-1 p-3 text-[11.5px] leading-relaxed text-muted">
              {[
                "Event id, timestamp and actor (worker, reviewer or system service)",
                "Action, plus the previous and new workflow state",
                "Evidence id, rule id and model version where relevant",
                "Whether a human confirmed the change",
              ].map((x) => (
                <div key={x} className="flex gap-1.5">
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-faint" />
                  <span>{x}</span>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-faint">
                Historical observations are never silently replaced: recaptured evidence keeps the original
                with a superseded-by link.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
