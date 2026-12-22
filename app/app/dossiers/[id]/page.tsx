"use client";
import {workspaceId} from "@/lib/workspace-key";
import {blocker} from "@/lib/report-policy";

import { useMemo,useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Download,
  FileJson,
  Printer,
  Send,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, KeyValue } from "@/components/ui";
import { ConfidenceMeter, FieldStateBadge, QualityBadge, SyntheticChip } from "@/components/common";
import { useAppStore } from "@/store/useAppStore";
import { evaluateRules, reviewReadiness, ruleSummary, evidenceCompleteness, mandatoryFieldsComplete } from "@/lib/rules";
import { TASK_PACK } from "@/lib/taskpack";
import { BUILD_STAMP, fmtDateTime } from "@/lib/utils";
import { cn } from "@/lib/utils";

function Section({
  n,
  title,
  children,
  right,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="print-break border-b border-line px-4 py-3 last:border-0">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-faint">
          <span className="font-mono">{String(n).padStart(2, "0")}</span> {title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export default function DossierPage() {
  const [saving,setSaving]=useState(false);
  const [submitError,setError]=useState("");
  const router=useRouter();
  const params = useParams<{ id: string }>();
  const tasks = useAppStore((s) => s.tasks);
  const setTaskState = useAppStore((s) => s.setTaskState);
  const notify = useAppStore((s) => s.notify);
  const task = tasks.find((t) => t.id === params.id);

  const outcomes = useMemo(() => (task ? evaluateRules(task) : []), [task]);
  const summary = ruleSummary(outcomes);
  const readiness = task ? reviewReadiness(task) : 0;
  const mf = task ? mandatoryFieldsComplete(task) : { done: 0, total: 0 };
  const ev = task ? evidenceCompleteness(task) : { done: 0, total: 0, pct: 0 };

  if (!task) {
    return (
      <div className="py-16 text-center">
        <p className="text-[13.5px] text-muted">That dossier does not exist.</p>
        <Link href="/app/dossiers" className="mt-2 inline-block text-[13px] font-medium text-primary">
          Back to dossiers
        </Link>
      </div>
    );
  }

  const status =
    task.state === "Reviewed"
      ? "Reviewed"
      : task.state === "Expert Review"
        ? "Under Review"
        : summary.blocking
          ? "Incomplete"
          : "Ready for Review";

  function exportJson() {
    const payload = {
      dossierVersion: BUILD_STAMP,
      generatedAt: new Date().toISOString(),
      status,
      synthetic: true,
      task: {
        code: task!.code,
        title: task!.title,
        site: task!.site,
        location: task!.location,
        state: task!.state,
        packId: task!.packId,
        packVersion: task!.packVersion,
        assignee: task!.assignee,
        assigneeId: task!.assigneeId,
      },
      checklist: task!.stepStatus,
      fields: task!.fields,
      evidence: task!.evidence.map((e) => ({
        id: e.id,
        type: e.type,
        label: e.label,
        stepId: e.stepId,
        capturedAt: e.capturedAt,
        quality: e.quality,
        qualityMetrics: e.qualityMetrics,
        service: e.service,
        version: e.version,
        supersedes: e.supersedes,
        supersededBy: e.supersededBy,
        transcript: e.transcript,
        extracted: e.extracted,
        hasBlob: !!e.dataUrl,
      })),
      validation: outcomes,
      conflicts: task!.conflicts,
      escalations: task!.escalations,
      reviewer: task!.reviewer,
      audit: task!.audit,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${task!.code}-dossier.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Structured JSON exported", "ok");
  }

  const photos = task.evidence.filter((e) => e.type === "photo" && !e.supersededBy);

  const problem=blocker(task);
  const attached=task.evidence.filter(e=>!e.supersededBy);
  const recorded=TASK_PACK.fields.filter(f=>task.fields[f.id]?.value!=null);
  const issues=outcomes.filter(o=>o.result==="fail" || o.result==="warn");
  const sent=["Expert Review","Reviewed"].includes(task.state);
  function revisit(stepId?:string){
    if(!task)return;
    const store=useAppStore.getState();
    store.setActiveTask(task.id);
    if(stepId)store.setCurrentStep(task.id,stepId);
  }
  return (
    <div className="space-y-3">
      <div className="worker-report no-print"><small className="section-label">{task.synthetic?"Practice report":"Field report"} · {task.site}</small><h1>{task.title}</h1>
      <section><h2>What you recorded</h2>{!recorded.length&&<p>No observations recorded yet.</p>}<dl>{recorded.map(f=>{const v=task.fields[f.id];return <div key={f.id}><dt>{f.label}</dt><dd>{String(v.value)} {v.unit}{v.evidenceId&&attached.some(e=>e.id===v.evidenceId)&&<a href={"#attachment-"+v.evidenceId}>View source</a>}</dd></div>})}</dl></section>
      <section><h2>Attached evidence <small>({attached.length})</small></h2>{!attached.length&&<p>No evidence attached yet.</p>}{attached.map(e=><details key={e.id} id={"attachment-"+e.id}><summary>{e.label} <small>· {e.type}</small></summary>{e.dataUrl&&["photo","document"].includes(e.type)&&<img src={e.dataUrl} alt={e.label}/>}{e.dataUrl?.startsWith("data:audio/")&&<audio controls src={e.dataUrl}/>}<p>{e.transcript||e.notes||e.label}</p><small>Quality: {e.quality}</small></details>)}</section>
      <section><h2>{sent?"Issues in this report":"What needs attention"}</h2>{issues.length===0?<p>No issues flagged by the task checks.</p>:<ul>{issues.map(o=><li key={o.ruleId}><strong>{o.reason||o.description}</strong><p>{o.resolution}</p>{!sent&&<Link href={o.stepId?"/app/copilot":"/app/validation"} onClick={()=>revisit(o.stepId)}>Check {o.stepId?"step":"issue"} →</Link>}</li>)}</ul>}</section>
      {!sent&&problem&&<p role="alert">{problem}</p>}{sent?<p role="status">{task.state==="Reviewed"?"Reviewed":"Submitted for review"}</p>:<button className="worker-button" disabled={saving||!!problem} onClick={async ()=>{
        setSaving(true);setError("");
        try{
          const r=await fetch("/api/reports",{method:"POST",headers:{"Content-Type":"application/json","x-workspace":workspaceId},body:JSON.stringify({action:"submit",id:task.id,version:task.sharedVersion,task})});
          if(!r.ok)throw Error(r.status===413?"Attachments exceed the upload limit.":(await r.json()).error||"Report could not be saved. Refresh and try again.");
          const saved=await r.json();
          useAppStore.setState(s=>({tasks:s.tasks.map(t=>t.id===task.id?saved.task:t)}));
          notify("Report submitted for review","ok");router.push("/app");
        }catch(err){setError(err instanceof Error?err.message:"Submission failed.");}finally{setSaving(false);}
      }}>Submit for review <Send size={16}/></button>}{submitError&&<p role="alert">{submitError}</p>}</div>
      <details className="report-extra"><summary>Full dossier and export options</summary>
      {/* toolbar */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <Link href="/app/dossiers">
          <Button size="sm" variant="ghost">
            <ArrowLeft size={12} /> Dossiers
          </Button>
        </Link>
        <Badge tone={status === "Reviewed" ? "primary" : status === "Under Review" ? "saffron" : status === "Incomplete" ? "critical" : "success"}>
          {status}
        </Badge>
        <SyntheticChip />
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer size={12} /> Print / PDF
          </Button>
          <Button size="sm" variant="secondary" onClick={exportJson}>
            <FileJson size={12} /> Export JSON
          </Button>

        </div>
      </div>

      {summary.blocking > 0 ? (
        <Card className="no-print flex items-start gap-2 border-critical/30 bg-critical-soft px-3 py-2">
          <TriangleAlert size={13} className="mt-0.5 shrink-0 text-critical" />
          <div className="text-[12px] leading-relaxed text-critical">
            <strong>{summary.blocking} blocking issue(s).</strong> This dossier can be exported but is marked
            Incomplete: unresolved items are printed in section 12 and are never hidden.
          </div>
        </Card>
      ) : null}

      {/* the document */}
      <Card className="print-page overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line bg-bg px-4 py-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              Task completion quality dossier
            </div>
            <h1 className="mt-0.5 text-[17px] font-semibold tracking-[-0.02em] text-fg">
              {task.code} · {task.title}
            </h1>
            <div className="mt-0.5 text-[11.5px] text-muted">
              {TASK_PACK.organizer} · pack {task.packVersion} · generated {fmtDateTime(new Date().toISOString())}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wide text-faint">Review readiness</div>
            <div className="font-mono text-[22px] font-semibold leading-none text-fg">{readiness}%</div>
            <div className="mt-1 text-[10px] text-faint">not a safety approval</div>
          </div>
        </div>

        <Section n={1} title="Task summary">
          <p className="text-[12.5px] leading-relaxed text-fg">
            Synthetic condition inspection of {task.title.split("—")[0].trim()} at {task.site},{" "}
            {task.location}. Workflow state <strong>{task.state}</strong>. Checklist{" "}
            {Object.values(task.stepStatus).filter((s) => s === "completed").length}/{TASK_PACK.steps.length}{" "}
            steps complete, evidence {ev.done}/{ev.total} required items, {mf.done}/{mf.total} mandatory fields
            recorded.
          </p>
        </Section>

        <Section n={2} title="Worker and task metadata">
          <div className="grid gap-x-6 sm:grid-cols-2">
            <div>
              <KeyValue k="Worker" v={`${task.assignee} (${task.assigneeId})`} />
              <KeyValue k="Site" v={task.site} />
              <KeyValue k="Location" v={task.location} />
            </div>
            <div>
              <KeyValue k="Priority" v={task.priority} />
              <KeyValue k="Created" v={fmtDateTime(task.createdAt)} />
              <KeyValue k="Last update" v={fmtDateTime(task.updatedAt)} />
            </div>
          </div>
        </Section>

        <Section n={3} title="Task pack version">
          <div className="grid gap-x-6 sm:grid-cols-2">
            <KeyValue k="Pack" v={TASK_PACK.id} mono />
            <KeyValue k="Version" v={task.packVersion} mono />
            <KeyValue k="Task type" v={TASK_PACK.taskType} />
            <KeyValue k="Organizer" v={TASK_PACK.organizer} />
          </div>
        </Section>

        <Section n={4} title="Checklist completion">
          <div className="space-y-1">
            {TASK_PACK.steps.map((s) => (
              <div key={s.id} className="flex items-center justify-between text-[11.5px]">
                <span className="text-fg">
                  {s.order}. {s.title}
                </span>
                <Badge
                  tone={
                    task.stepStatus[s.id] === "completed"
                      ? "success"
                      : task.stepStatus[s.id] === "escalated"
                        ? "saffron"
                        : task.stepStatus[s.id] === "not-started"
                          ? "neutral"
                          : "warning"
                  }
                >
                  {task.stepStatus[s.id] ?? "not-started"}
                </Badge>
              </div>
            ))}
          </div>
        </Section>

        <Section n={5} title="Recorded observations">
          <div className="space-y-1">
            {Object.values(task.fields)
              .filter((f) => f.sourceKind === "reported" && f.value !== null && f.value !== "")
              .map((f) => (
                <div key={f.fieldId} className="flex items-start justify-between gap-3 text-[11.5px]">
                  <span className="text-muted">{TASK_PACK.fields.find((x) => x.id === f.fieldId)?.label}</span>
                  <span className="text-right text-fg">
                    {String(f.value) === "true" ? "yes" : String(f.value) === "false" ? "no" : String(f.value)}
                    {f.transcript ? <span className="block text-[10px] italic text-faint">“{f.transcript}”</span> : null}
                  </span>
                </div>
              ))}
          </div>
        </Section>

        <Section n={6} title="Extracted measurements">
          <table className="w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[10px] uppercase tracking-wide text-faint">
                <th className="py-1 font-medium">Field</th>
                <th className="py-1 font-medium">Value</th>
                <th className="py-1 font-medium">Source</th>
                <th className="py-1 font-medium">Evidence</th>
                <th className="py-1 font-medium">Confidence</th>
                <th className="py-1 font-medium">State</th>
              </tr>
            </thead>
            <tbody>
              {TASK_PACK.fields
                .filter((s) => task.fields[s.id])
                .map((s) => {
                  const f = task.fields[s.id];
                  return (
                    <tr key={s.id} className="border-b border-line/60">
                      <td className="py-1 text-fg">{s.label}</td>
                      <td className="py-1 font-mono text-fg">
                        {f.value === null ? "null" : String(f.value)} {s.unit ?? ""}
                      </td>
                      <td className="py-1 text-muted">{f.sourceKind}</td>
                      <td className="py-1 font-mono text-[10.5px] text-primary">{f.evidenceId ?? "—"}</td>
                      <td className="py-1">
                        <ConfidenceMeter value={f.confidence} />
                      </td>
                      <td className="py-1">
                        <FieldStateBadge state={f.state} />
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </Section>

        <Section n={7} title="Evidence references for material facts">
          <div className="space-y-1">
            {TASK_PACK.fields
              .filter((s) => task.fields[s.id]?.evidenceId)
              .map((s) => {
                const f = task.fields[s.id];
                return (
                  <div key={s.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-muted">{s.label}</span>
                    <span className="font-mono text-fg">
                      {String(f.value)} {s.unit ?? ""} ← {f.evidenceId}
                    </span>
                  </div>
                );
              })}
          </div>
        </Section>

        <Section n={8} title="Photographic and document evidence">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {photos.map((p) => (
              <div key={p.id} className="overflow-hidden rounded-md border border-line">
                {p.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.dataUrl} alt={p.label} className="h-[58px] w-full object-cover" />
                ) : (
                  <div className="grid h-[58px] place-items-center bg-bg text-[10px] text-faint">no image</div>
                )}
                <div className="px-1 py-0.5">
                  <div className="truncate font-mono text-[9.5px] text-fg">{p.id}</div>
                  <div className="text-[8px] text-faint">{p.quality}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section
          n={9}
          title="Validation results"
          right={
            <div className="flex gap-1">
              <Badge tone="success">{summary.pass} pass</Badge>
              <Badge tone="critical">{summary.fail} fail</Badge>
              <Badge tone="warning">{summary.warn} warn</Badge>
            </div>
          }
        >
          <div className="space-y-1">
            {outcomes
              .filter((o) => o.result !== "pass")
              .map((o) => (
                <div key={o.ruleId} className="text-[11px]">
                  <span className="font-mono text-[10px] text-faint">{o.ruleId}</span>{" "}
                  <span className="text-fg">{o.description}</span>
                  <span className="block text-[10.5px] text-muted">{o.reason}</span>
                </div>
              ))}
            {outcomes.every((o) => o.result === "pass") ? (
              <div className="text-[11.5px] text-success">All deterministic checks pass.</div>
            ) : null}
          </div>
        </Section>

        <Section n={10} title="Calculation breakdowns">
          {TASK_PACK.calculations.map((c) => (
            <div key={c.id} className="mb-1.5 rounded border border-line bg-bg px-2 py-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-fg">{c.label}</span>
                <span className="font-mono text-[11px] text-primary">
                  {String(task.fields[c.id === "calc-remaining" ? "remaining_service_hours" : "temperature_margin"]?.value ?? "null")}
                </span>
              </div>
              <div className="font-mono text-[10px] text-muted">{c.expression}</div>
            </div>
          ))}
        </Section>

        <Section n={11} title="Contradiction and resolution history">
          {task.conflicts.length === 0 ? (
            <div className="text-[11.5px] text-muted">No contradictions detected.</div>
          ) : (
            task.conflicts.map((c) => (
              <div key={c.id} className="mb-1 text-[11px]">
                <span className="font-semibold text-fg">{c.fieldId}: </span>
                <span className="text-muted">{c.values.map((v) => `${v.value}${v.unit ?? ""} (${v.evidenceId})`).join(" vs ")}</span>
                <span className={cn("ml-1", c.resolved ? "text-success" : "text-critical")}>
                  {c.resolved ? `→ resolved: ${c.resolution}` : "→ still open"}
                </span>
              </div>
            ))
          )}
        </Section>

        <Section n={12} title="Missing or unresolved information">
          {(() => {
            const missing = outcomes.filter((o) => o.result === "fail").map((o) => o.description);
            return missing.length ? (
              <ul className="space-y-0.5">
                {missing.map((m, i) => (
                  <li key={i} className="flex gap-1.5 text-[11px] text-critical">
                    <TriangleAlert size={9} className="mt-0.5 shrink-0" /> {m}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-[11.5px] text-success">Nothing outstanding.</div>
            );
          })()}
        </Section>

        <Section n={13} title="Confidence and limitations">
          <div className="space-y-1 text-[11px] leading-relaxed text-muted">
            <p>
              Field confidences are reported per value and are never combined into a single accuracy score.
              Values with no reliable confidence show “confidence unavailable”.
            </p>
            <p>
              Quality metrics are measured on the captured frame (Laplacian variance for sharpness, mean
              luminance for exposure). They describe the image, not the equipment.
            </p>
            <p className="font-medium text-fg">
              Workflow completeness does not establish professional, technical or safety approval.
            </p>
          </div>
        </Section>

        <Section n={14} title="Professional escalation requests">
          {task.escalations.length === 0 ? (
            <div className="text-[11.5px] text-muted">No escalation raised for this task.</div>
          ) : (
            task.escalations.map((e) => (
              <div key={e.id} className="mb-2 rounded border border-line px-2 py-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] text-faint">{e.id}</span>
                  <Badge tone={e.status === "answered" ? "success" : e.status === "returned" ? "warning" : "saffron"}>
                    {e.status}
                  </Badge>
                </div>
                <div className="mt-0.5 text-[11.5px] font-medium text-fg">{e.workerRequest}</div>
                <div className="mt-0.5 text-[10.5px] text-muted">{e.reason}</div>
                <div className="mt-1 text-[10.5px] text-fg">
                  <span className="font-semibold">Required: </span>
                  {e.requiredQualification}
                </div>
                {e.observedFacts.length ? (
                  <ul className="mt-1 space-y-0.5">
                    {e.observedFacts.slice(0, 6).map((f, i) => (
                      <li key={i} className="text-[10.5px] text-muted">
                        • {f}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))
          )}
        </Section>

        <Section n={15} title="Reviewer remarks">
          {task.reviewer?.name ? (
            <div className="rounded border border-line bg-bg px-2 py-1.5">
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={11} className="text-success" />
                <span className="text-[11.5px] font-semibold text-fg">{task.reviewer.name}</span>
                <span className="text-[10.5px] text-muted">{task.reviewer.qualification}</span>
                <span className="ml-auto text-[10px] text-faint">{task.reviewer.signedAt ? fmtDateTime(task.reviewer.signedAt) : ""}</span>
              </div>
              <div className="mt-1 text-[11.5px] leading-relaxed text-fg">{task.reviewer.conclusion}</div>
              {task.reviewer.remarks ? (
                <div className="mt-0.5 text-[10.5px] text-muted">Remarks: {task.reviewer.remarks}</div>
              ) : null}
              <div className="mt-1 text-[10px] text-faint">
                Professional conclusion — structurally separate from worker observations and AI suggestions.
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11.5px] text-muted">
              <ShieldAlert size={10} className="text-saffron" /> Awaiting a qualified reviewer.
            </div>
          )}
        </Section>

        <Section n={16} title="Audit trail">
          <div className="space-y-0.5">
            {task.audit.slice(-14).map((a) => (
              <div key={a.id} className="flex gap-2 text-[10.5px]">
                <span className="shrink-0 font-mono text-faint">{fmtDateTime(a.at).slice(-8)}</span>
                <span className="shrink-0 font-medium text-fg">{a.actor}</span>
                <span className="text-muted">{a.action}</span>
                {a.detail ? <span className="truncate text-faint">· {a.detail}</span> : null}
              </div>
            ))}
          </div>
        </Section>

        <div className="flex items-center justify-between border-t border-line bg-bg px-4 py-2 text-[10px] text-faint">
          <span>{BUILD_STAMP} · synthetic demo dossier</span>
          <span className="flex items-center gap-1">
            <BadgeCheck size={9} /> readiness ≠ certification
          </span>
        </div>
      </Card>

      <Card className="no-print flex items-center gap-2 px-3 py-2">
        <Download size={12} className="text-muted" />
        <span className="text-[11.5px] text-muted">
          Print / PDF uses the browser&apos;s own PDF engine through a dedicated print stylesheet — no extra
          dependency, and the A4 layout is fixed in <code className="font-mono text-[10.5px]">app/globals.css</code>.
        </span>
      </Card>
      </details>
    </div>
  );
}
