"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, Download, FileText, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Progress } from "@/components/ui";
import { SyntheticChip, WorkflowChip } from "@/components/common";
import { evaluateRules, reviewReadiness, ruleSummary } from "@/lib/rules";
import { useAppStore } from "@/store/useAppStore";
import { fmtDate } from "@/lib/utils";

function dossierStatus(task: ReturnType<typeof useAppStore.getState>["tasks"][number]) {
  const rs = ruleSummary(evaluateRules(task));
  if (task.state === "Reviewed") return "Reviewed" as const;
  if (task.state === "Expert Review") return "Under Review" as const;
  if (rs.blocking > 0) return "Incomplete" as const;
  if (rs.blocking === 0 && task.evidence.length > 0) return "Ready for Review" as const;
  return "Draft" as const;
}

const TONE = {
  Draft: "neutral",
  Incomplete: "critical",
  "Ready for Review": "success",
  "Under Review": "saffron",
  Reviewed: "primary",
} as const;

export default function DossiersPage() {
  const tasks = useAppStore((s) => s.tasks);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Task dossiers</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Structured, evidence-backed reports. Review readiness is not a safety approval.
          </p>
        </div>
        <SyntheticChip />
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {tasks.map((t) => {
          const status = dossierStatus(t);
          const rs = ruleSummary(evaluateRules(t));
          const readiness = reviewReadiness(t);
          const openEsc = t.escalations.filter((e) => e.status === "open").length;
          return (
            <Card key={t.id} className="flex flex-col overflow-hidden">
              <div className="flex items-start justify-between gap-2 border-b border-line px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <FileText size={12} className="text-muted" />
                    <span className="font-mono text-[11.5px] text-faint">{t.code}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[13.5px] font-semibold text-fg">{t.title}</div>
                </div>
                <Badge tone={TONE[status]}>{status}</Badge>
              </div>

              <div className="flex-1 space-y-2 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-muted">Review readiness</span>
                  <span className="font-mono text-fg">{readiness}%</span>
                </div>
                <Progress value={readiness} tone={readiness > 85 ? "success" : readiness > 60 ? "saffron" : "critical"} height={4} />

                <div className="flex flex-wrap gap-1 pt-0.5">
                  <Badge tone="neutral">{t.evidence.filter((e) => !e.supersededBy).length} evidence</Badge>
                  <Badge tone={rs.blocking ? "critical" : "success"}>{rs.blocking} blocking</Badge>
                  {openEsc ? (
                    <Badge tone="saffron">
                      <ShieldAlert size={9} /> {openEsc} escalation
                    </Badge>
                  ) : null}
                </div>
                <div className="text-[11px] text-faint">updated {fmtDate(t.updatedAt)}</div>
              </div>

              <div className="flex items-center gap-2 border-t border-line bg-bg px-3 py-2">
                <WorkflowChip state={t.state} />
                <Link href={`/app/dossiers/${t.id}`} className="ml-auto">
                  <Button size="sm" variant="primary">
                    Open dossier <ArrowRight size={11} />
                  </Button>
                </Link>
              </div>
            </Card>
          );
        })}
      </div>

      {!tasks.length ? (
        <Card className="p-6">
          <EmptyState title="No dossiers yet" body="Complete a checklist to generate one." icon={<BadgeCheck size={18} />} />
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="What a dossier contains"
          subtitle="16 sections, all traceable to evidence"
          icon={<Download size={13} />}
        />
        <div className="grid grid-cols-2 gap-1.5 p-3 sm:grid-cols-4">
          {[
            "Task summary",
            "Worker & task metadata",
            "Task pack version",
            "Checklist completion",
            "Recorded observations",
            "Extracted measurements",
            "Evidence references",
            "Photographic evidence",
            "Validation results",
            "Calculation breakdowns",
            "Contradiction history",
            "Missing information",
            "Confidence & limitations",
            "Escalation requests",
            "Reviewer remarks",
            "Audit trail",
          ].map((s, i) => (
            <div key={s} className="flex items-center gap-1.5 rounded-md border border-line bg-bg px-1.5 py-1">
              <span className="font-mono text-[10px] text-faint">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-[11px] text-fg">{s}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
