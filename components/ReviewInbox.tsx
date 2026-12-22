"use client";
import { inspect, organizerPack } from "@/lib/organizer";
import { PhotoProof } from "./PhotoProof";
import { workspaceId } from "@/lib/workspace-key";
import { useEffect, useState } from "react";
import { loadReports } from "@/lib/load-reports";
import { blocker } from "@/lib/report-policy";
import type { Task } from "@/lib/types";
import { evaluateRules } from "@/lib/rules";
import { getPack } from "@/lib/taskpack";
type Row = { owner: string; worker: string; version: string; task: Task };
export function ReviewInbox() {
  const [rows, setRows] = useState<Row[]>([]),
    [message, status] = useState("Loading reports…"),
    [busy, setBusy] = useState(false);
  async function refresh() {
    try {
      setRows(await loadReports(true));
      status("");
    } catch {
      status("Could not load reports. Try refreshing.");
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function decide(row: Row, form: HTMLFormElement, action: string) {
    const data = new FormData(form);
    if (action === "return" && !String(data.get("note") || "").trim()) {
      status("Describe the change the worker needs to make.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace": workspaceId,
        },
        body: JSON.stringify({
          owner: row.owner,
          id: row.task.id,
          version: row.version,
          action,
          note: data.get("note"),
          stepId: data.get("step"),
        }),
      });
      if (!r.ok) {
        status((await r.json()).error || "Decision failed.");
        return;
      }
      await refresh();
      status(
        action === "approve" ? "Report approved." : "Change request saved.",
      );
    } catch {
      status("Decision could not be saved. Refresh the queue and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="worker-report">
      <h1>Review inbox</h1>
      <button onClick={refresh}>Refresh queue</button>
      <p role="status">{message}</p>
      {!message && !rows.some((r) => r.task.state === "Expert Review") && (
        <p>No reports waiting for review.</p>
      )}
      {rows
        .filter((r) => r.task.state === "Expert Review")
        .map((row) => (
          <section key={row.owner + row.task.id + row.version}>
            <small>
              {row.task.synthetic ? "Practice report - " : ""}
              {row.worker} · {row.task.site}
            </small>
            <h2>{row.task.title}</h2>
            {row.task.audit
              .slice()
              .reverse()
              .find(
                (e) =>
                  e.role === "reviewer" && e.action === "Changes requested",
              )?.detail && (
              <p>
                <strong>Resubmitted · Previous request</strong>
                <br />
                {
                  row.task.audit
                    .slice()
                    .reverse()
                    .find(
                      (e) =>
                        e.role === "reviewer" &&
                        e.action === "Changes requested",
                    )?.detail
                }
              </p>
            )}
            {blocker(row.task) && <p role="alert">{blocker(row.task)}</p>}
            {row.task.escalations.map((e) => (
              <p key={e.id}>
                Expert question ({e.status}): {e.workerRequest}
              </p>
            ))}
            <details>
              <summary>Observations and evidence</summary>
              <Results task={row.task} />
              {evaluateRules(row.task)
                .filter((o) => o.result === "fail" || o.result === "warn")
                .map((o) => (
                  <p key={o.ruleId}>{o.reason}</p>
                ))}
              {getPack(row.task.packId).fields.map((f) => (
                <p key={f.id}>
                  {f.label}: {String(row.task.fields[f.id]?.value ?? "Missing")}{" "}
                  {f.unit}{" "}
                  {row.task.fields[f.id]?.confidence != null && (
                    <small>
                      {Math.round(row.task.fields[f.id].confidence! * 100)}%
                      confidence
                    </small>
                  )}{" "}
                  {row.task.fields[f.id]?.evidenceId && (
                    <a
                      href={
                        "#" +
                        row.owner +
                        "-" +
                        row.task.id +
                        "-" +
                        row.task.fields[f.id].evidenceId
                      }
                    >
                      Source
                    </a>
                  )}
                  {row.task.evidence
                    .filter(
                      (e) =>
                        !e.supersededBy &&
                        e.type === "photo" &&
                        e.photoReview?.sourceId ===
                          row.task.fields[f.id]?.evidenceId &&
                        e.photoReview,
                    )
                    .map((e) => (
                      <a
                        key={e.id}
                        href={"#" + row.owner + "-" + row.task.id + "-" + e.id}
                        onClick={() => {
                          const el = document.getElementById(
                            row.owner + "-" + row.task.id + "-" + e.id,
                          );
                          if (el instanceof HTMLDetailsElement) el.open = true;
                        }}
                      >
                        {" "}
                        · View photo
                      </a>
                    ))}
                </p>
              ))}
              {row.task.evidence
                .filter((e) => !e.supersededBy)
                .map((e) => (
                  <details
                    id={row.owner + "-" + row.task.id + "-" + e.id}
                    key={e.id}
                  >
                    <summary>
                      {e.simulated ? "Sample - " : ""}
                      {e.label} · {e.quality}
                    </summary>
                    {e.dataUrl?.startsWith("data:image/") && (
                      <PhotoProof
                        src={e.dataUrl}
                        marks={e.photoReview?.marks ?? []}
                      />
                    )}
                    {e.dataUrl?.startsWith("data:audio/") && (
                      <audio controls src={e.dataUrl} />
                    )}
                    <p>{e.transcript || e.notes}</p>
                    {e.extracted?.map((x, i) => (
                      <p key={i}>
                        {x.fieldId}: {x.value}
                      </p>
                    ))}
                  </details>
                ))}
              {row.task.conflicts
                .filter((c) => !c.resolved)
                .map((c) => (
                  <p key={c.id}>Conflicting readings: {c.fieldId}</p>
                ))}
            </details>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void decide(
                  row,
                  e.currentTarget,
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) || "",
                );
              }}
            >
              <label>
                Step to correct{" "}
                <select name="step">
                  {getPack(row.task.packId)
                    .steps.filter(
                      (s) =>
                        getPack(row.task.packId).taskType !==
                          "clinical-documentation" || s.fieldIds.length > 0,
                    )
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Reviewer note{" "}
                <textarea
                  placeholder="Explain the correction or answer the open question."
                  name="note"
                  maxLength={2000}
                />
              </label>
              <button disabled={busy} value="return">
                Request changes
              </button>{" "}
              <button
                className="worker-button"
                disabled={busy || !!blocker(row.task)}
                value="approve"
              >
                Approve report
              </button>
            </form>
          </section>
        ))}
    </main>
  );
}

function Results({ task }: { task: Task }) {
  const pack = organizerPack(task.packId);
  if (!pack) return null;
  return (
    <div>
      <small>
        {pack.organizer} · v{pack.version}
      </small>
      {inspect(pack, task).calculations.map((c) => (
        <p key={c.id}>
          <strong>{c.label}</strong> {c.value} {c.unit} ·{" "}
          {[c.left, c.op, c.right].join(" ")}
        </p>
      ))}
    </div>
  );
}
