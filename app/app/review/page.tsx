"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  FileSearch,
  Lock,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Select, Textarea } from "@/components/ui";
import { EvidenceThumb, SyntheticChip } from "@/components/common";
import { useAppStore } from "@/store/useAppStore";
import { TASK_PACK } from "@/lib/taskpack";
import { fmtDateTime } from "@/lib/utils";
import { cn } from "@/lib/utils";

const QUALIFICATIONS = [
  "Mechanical maintenance engineer (rotating equipment)",
  "Licensed electrical engineer / supervisor",
  "Structural engineer",
  "Fire & safety officer",
  "Finance / claims reviewer",
];

import { getPack as reviewPack } from "@/lib/taskpack";
export default function ReviewPage() {
  const tasks = useAppStore((s) => s.tasks);
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const signOff = useAppStore((s) => s.reviewerSignOff);
  const returnTask = useAppStore((s) => s.reviewerReturn);
  const notify = useAppStore((s) => s.notify);

  const pending = tasks.filter((t) => t.state==="Expert Review" || t.escalations.some((e) => e.status === "open" || e.status === "under-review"));
  const [selectedId, setSelectedId] = useState<string>(pending[0]?.id ?? tasks[0]?.id ?? "");
  const task = tasks.find((t) => t.id === selectedId) ?? tasks[0];

  const [name, setName] = useState("A. Deshmukh");
  const [qualification, setQualification] = useState(QUALIFICATIONS[0]);
  const [conclusion, setConclusion] = useState("");
  const [remarks, setRemarks] = useState("");

  const [fixStep,chooseStep]=useState("");
  const isReviewer = role === "reviewer";
  const escalation = task?.escalations.find((e) => e.status === "open" || e.status === "under-review");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Expert review</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Human-in-the-loop. Worker observations, AI suggestions and professional conclusions stay
            structurally separate.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SyntheticChip />
          {!isReviewer ? (
            <Button size="sm" variant="saffron" onClick={() => setRole("reviewer")}>
              <UserCheck size={12} /> Switch to reviewer role
            </Button>
          ) : (
            <Badge tone="success" dot>
              Reviewer role active
            </Badge>
          )}
        </div>
      </div>

      {!isReviewer ? (
        <Card className="flex items-start gap-2 border-saffron/40 bg-saffron-soft px-3 py-2">
          <Lock size={13} className="mt-0.5 shrink-0 text-[#9a3412] dark:text-saffron" />
          <p className="text-[12px] leading-relaxed text-[#7c2d12] dark:text-saffron">
            You are in the worker role. Conclusions and sign-off are disabled — a worker or the AI can never
            impersonate an authorised reviewer. Switch role above to use the reviewer workspace.
          </p>
        </Card>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* queue */}
        <Card className="overflow-hidden">
          <CardHeader title="Review queue" subtitle={`${pending.length} task(s) with open escalations`} />
          <div className="divide-y divide-line">
            {pending.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12.5px] text-faint">Queue is clear.</div>
            ) : null}
            {pending.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedId(t.id)}
                className={cn(
                  "flex w-full items-start gap-2 px-3 py-2 text-left transition-colors",
                  t.id === selectedId ? "bg-primary-soft/60" : "hover:bg-bg",
                )}
              >
                <ShieldAlert size={13} className="mt-0.5 shrink-0 text-saffron" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-medium text-fg">{t.code}</div>
                  <div className="truncate text-[11px] text-muted">{t.title}</div>
                  <div className="mt-0.5 text-[10.5px] text-faint">
                    {t.escalations.filter((e) => e.status === "open").length} open · {t.state}
                  </div>
                </div>
              </button>
            ))}
            <div className="px-3 py-2">
              <div className="mb-1 text-[10.5px] uppercase tracking-wide text-faint">All tasks</div>
              {tasks
                .filter((t) => !pending.some((p) => p.id === t.id))
                .map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      "block w-full truncate rounded px-1 py-1 text-left text-[11.5px]",
                      t.id === selectedId ? "bg-primary-soft/60 text-primary" : "text-muted hover:bg-bg",
                    )}
                  >
                    {t.code} · {t.state}
                  </button>
                ))}
            </div>
          </div>
        </Card>

        {/* detail */}
        {task ? (
          <div className="space-y-3">
            <Card>
              <CardHeader
                title={`${task.code} · ${task.title}`}
                subtitle={`${task.site} · worker ${task.assignee} (${task.assigneeId}) · updated ${fmtDateTime(task.updatedAt)}`}
                right={
                  <Link href={`/app/dossiers/${task.id}`}>
                    <Button size="sm" variant="secondary">
                      <FileSearch size={12} /> Open dossier
                    </Button>
                  </Link>
                }
              />
              {escalation ? (
                <div className="space-y-2 p-3.5">
                  <div className="rounded-lg border border-saffron/40 bg-saffron-soft px-2.5 py-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] text-faint">{escalation.id}</span>
                      <Badge tone="saffron">{escalation.status}</Badge>
                    </div>
                    <div className="mt-1 text-[13px] font-medium text-fg">{escalation.workerRequest}</div>
                    <div className="mt-0.5 text-[11.5px] text-muted">{escalation.reason}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <Badge tone="neutral">requires: {escalation.requiredQualification}</Badge>
                      <Badge tone="neutral">{escalation.relatedEvidenceIds.length} evidence</Badge>
                    </div>
                  </div>

                  <div className="grid gap-2 md:grid-cols-2">
                    <div className="rounded-lg border border-line p-2">
                      <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-faint">
                        Observed facts (worker / evidence)
                      </div>
                      {escalation.observedFacts.length ? (
                        escalation.observedFacts.map((f, i) => (
                          <div key={i} className="border-b border-line/60 py-0.5 text-[11.5px] text-fg last:border-0">
                            {f}
                          </div>
                        ))
                      ) : (
                        <div className="text-[11.5px] text-faint">None recorded.</div>
                      )}
                    </div>
                    <div className="rounded-lg border border-line p-2">
                      <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-faint">
                        Unresolved issues
                      </div>
                      {escalation.unresolvedIssues.length ? (
                        escalation.unresolvedIssues.map((f, i) => (
                          <div key={i} className="border-b border-line/60 py-0.5 text-[11.5px] text-critical last:border-0">
                            {f}
                          </div>
                        ))
                      ) : (
                        <div className="text-[11.5px] text-success">None.</div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-faint">
                      Evidence attached to this escalation
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {task.evidence
                        .filter((e) => escalation.relatedEvidenceIds.includes(e.id))
                        .map((e) => (
                          <div key={e.id} className="flex items-center gap-1.5 rounded-lg border border-line px-1.5 py-1">
                            <EvidenceThumb dataUrl={e.dataUrl} quality={e.quality} size={28} />
                            <div>
                              <div className="text-[11px] font-medium text-fg">{e.id}</div>
                              <div className="text-[10px] text-faint">{e.quality}</div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4">
                  <EmptyState
                    icon={<BadgeCheck size={18} />}
                    title="No open escalation on this task"
                    body="Pick a task from the queue. Escalations are created when a worker asks for a conclusion outside their authority."
                  />
                </div>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Professional conclusion"
                subtitle="Recorded under your qualification — separate from AI output and worker observations"
                icon={<ShieldCheck size={13} />}
                right={
                  task.reviewer?.signedAt ? <Badge tone="success">signed {fmtDateTime(task.reviewer.signedAt)}</Badge> : null
                }
              />
              <div className="space-y-2 p-3.5">
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-muted">Reviewer name</span>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!isReviewer}
                      className="mt-1"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-muted">Qualification</span>
                    <Select
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                      disabled={!isReviewer}
                      className="mt-1 w-full"
                    >
                      {QUALIFICATIONS.map((q) => (
                        <option key={q}>{q}</option>
                      ))}
                    </Select>
                  </label>
                </div>
                <label className="block">
                  <span className="text-[11.5px] font-medium text-muted">Conclusion</span>
                  <Textarea
                    rows={3}
                    value={conclusion}
                    onChange={(e) => setConclusion(e.target.value)}
                    disabled={!isReviewer}
                    placeholder="e.g. Bearing replacement required before next run cycle. Temperature excursion consistent with bearing degradation. Unit may continue at reduced load pending maintenance window."
                    className="mt-1"
                  />
                </label>
                <label className="block">
                  <span className="text-[11.5px] font-medium text-muted">Remarks / conditions</span>
                  <Input
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    disabled={!isReviewer}
                    placeholder="Conditions, follow-ups, review scope"
                    className="mt-1"
                  />
                </label>
                <label>Step to correct <select value={fixStep||task.currentStepId} onChange={e=>chooseStep(e.target.value)}>{reviewPack(task.packId).steps.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!isReviewer || !conclusion.trim()}
                    onClick={() => {
                      signOff(task.id, { conclusion, remarks, name, qualification });
                      notify("Conclusion recorded and signed — dossier marked Reviewed", "ok");
                    }}
                  >
                    <ShieldCheck size={12} /> Sign off within authority
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!isReviewer || !remarks.trim()}
                    onClick={() => {
                      returnTask(task.id, remarks.trim(), fixStep||task.currentStepId);
                      notify("Task returned to the worker", "warn");
                    }}
                  >
                    <ArrowLeft size={12} /> Return for more evidence
                  </Button>
                  {!isReviewer ? (
                    <span className="text-[11px] text-faint">Disabled in the worker role.</span>
                  ) : null}
                </div>
                <p className="text-[11px] leading-relaxed text-muted">
                  The copilot never fills this section. Sign-off requires the reviewer role and is written to
                  the audit trail with a separate actor and timestamp.
                </p>
              </div>
            </Card>

            <Card>
              <CardHeader title="What the copilot is allowed to say" icon={<MessageSquare size={13} />} />
              <div className="space-y-1.5 p-3.5">
                {TASK_PACK.authorityBoundaries.map((b) => (
                  <div key={b} className="flex items-start gap-1.5 text-[11.5px] text-muted">
                    <ShieldAlert size={10} className="mt-0.5 shrink-0 text-critical" />
                    <span>Never decided by the copilot: {b}</span>
                  </div>
                ))}
                <Link
                  href="/app/evaluation"
                  className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-primary hover:underline"
                >
                  See the authority test in the Evaluation Lab <ArrowRight size={10} />
                </Link>
              </div>
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  );
}
