"use client";
import { inspect, organizerPack } from "@/lib/organizer";
import { ReportBook } from "./ReportBook";
import { SpaceHeader } from "./Workspace";
import { RefreshCw, Inbox, Check, Undo2 } from "lucide-react";
import { workspaceId } from "@/lib/workspace-key";
import { useEffect, useState } from "react";
import { loadReports } from "@/lib/load-reports";
import { blocker, correctionSteps } from "@/lib/report-policy";
import type { Task } from "@/lib/types";
import { evaluateRules } from "@/lib/rules";

type Row = { owner: string; worker: string; version: string; task: Task };
export function ReviewInbox() {
  const [rows, setRows] = useState<Row[]>([]),
    [message, status] = useState("Loading reports…"),
    [busy, setBusy] = useState(false);
  const [selected, select] = useState("");
  const [refreshing, loading] = useState(true);
  const key = (row: Row) => row.owner + ":" + row.task.id;
  const row = rows.find((r) => key(r) === selected) ?? rows[0];
  const [dirty, markDirty] = useState(false);
  function canLeave() {
    return (
      !dirty ||
      window.confirm("Discard your unsaved review note and step selection?")
    );
  }
  async function refresh() {
    loading(true);
    try {
      setRows(await loadReports(true));
      status("");
      return true;
    } catch {
      status("Could not load reports. Try refreshing.");
      return false;
    } finally {
      loading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function decide(row: Row, form: HTMLFormElement, action: string) {
    if (busy || refreshing || !["approve", "return"].includes(action)) return;
    const data = new FormData(form);
    if (
      action === "approve" &&
      row.task.escalations.some((e) => e.status === "open") &&
      !String(data.get("note") || "").trim()
    ) {
      status(
        "Add a reviewer note addressing the open questions before approval.",
      );
      form.querySelector("textarea")?.focus();
      return;
    }
    if (action === "return" && !String(data.get("note") || "").trim()) {
      status("Describe the change the worker needs to make.");
      return;
    }
    if (action === "return" && !data.get("step")) {
      status("Choose the step to correct.");
      return;
    }
    if (
      action === "approve" &&
      !window.confirm(
        "Approve " +
          row.task.title +
          " for " +
          row.worker +
          "? This completes the review.",
      )
    )
      return;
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
      markDirty(false);
      setRows((old) => old.filter((r) => key(r) !== key(row)));
      if (!(await refresh())) {
        status("Decision saved. Refresh to update the queue.");
        return;
      }
      status(
        action === "approve" ? "Report approved." : "Change request saved.",
      );
    } catch {
      status("Decision could not be saved. Refresh the queue and try again.");
    } finally {
      setBusy(false);
    }
  }
  const previous = row?.task.audit
    .slice()
    .reverse()
    .find(
      (e) => e.role === "reviewer" && e.action === "Changes requested",
    )?.detail;
  const problem = row && blocker(row.task);
  return (
    <>
      <SpaceHeader />
      <main className="rb-inbox">
        <header>
          <div>
            <small>Expert workspace</small>
            <h1>Review inbox</h1>
          </div>
          <button
            className="rb-chip"
            disabled={busy || refreshing}
            onClick={() => {
              if (canLeave()) void refresh();
            }}
          >
            <RefreshCw size={16} />
            Refresh queue
          </button>
        </header>
        {message && <p role="status">{message}</p>}
        {!row && !refreshing && !message.startsWith("Could not") && (
          <div className="rb-empty">
            <Inbox />
            No reports waiting for review.
          </div>
        )}
        {row && (
          <div className="rb-grid">
            <nav aria-label="Waiting reports">
              <h3>Waiting · {rows.length}</h3>
              {rows.map((r) => (
                <button
                  key={key(r)}
                  disabled={busy || refreshing}
                  aria-pressed={row === r}
                  onClick={() => {
                    if (row === r || !canLeave()) return;
                    markDirty(false);
                    select(key(r));
                    status("");
                  }}
                >
                  <strong>{r.task.title}</strong>
                  <small>
                    {r.worker} · {r.task.site}
                  </small>
                </button>
              ))}
            </nav>
            <div key={key(row) + row.version}>
              <ReportBook task={row.task} reviewer>
                <strong>
                  {row.worker} · {row.task.site}
                </strong>
                {previous && (
                  <p className="rb-warning">
                    Resubmitted · Previous request
                    <br />
                    {previous}
                  </p>
                )}
                {problem && (
                  <p role="alert" className="rb-warning">
                    {problem}
                  </p>
                )}
                {row.task.escalations.map((e) => (
                  <p key={e.id} className="rb-warning">
                    Expert question ({e.status}) · {e.workerRequest}
                  </p>
                ))}
                {evaluateRules(row.task)
                  .filter((o) => o.result === "fail" || o.result === "warn")
                  .map((o) => (
                    <p className="rb-warning" key={o.ruleId}>
                      {o.reason}
                    </p>
                  ))}
                <Results task={row.task} />
              </ReportBook>
            </div>
            <form
              onChange={() => markDirty(true)}
              className="rb-decision"
              key={"decision" + key(row) + row.version}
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
              <h2>Your decision</h2>
              <label>
                Reviewer note
                <textarea
                  name="note"
                  maxLength={2000}
                  placeholder="What should the worker check or change?"
                />
              </label>
              <label>
                Step to correct
                <select name="step" defaultValue="">
                  <option value="">Choose for a change request</option>
                  {correctionSteps(row.task).map((step) => (
                    <option key={step.id} value={step.id}>
                      {step.title}
                    </option>
                  ))}
                </select>
              </label>
              <button disabled={busy || refreshing} value="return">
                <Undo2 size={17} />
                Request changes
              </button>
              <button
                disabled={busy || refreshing || !!problem}
                value="approve"
              >
                <Check size={18} />
                Approve report
              </button>
              {message && !refreshing && <small>{message}</small>}
            </form>
          </div>
        )}
      </main>
    </>
  );
}

function Results({ task }: { task: Task }) {
  const pack = organizerPack(task.packId);
  if (!pack) return null;
  const operand = (id: string | number) =>
    typeof id === "number"
      ? id
      : (task.fields[id]?.value ??
        pack.fields.find((f) => f.id === id)?.label ??
        id);
  return (
    <div>
      <small>
        {pack.organizer} · v{pack.version}
      </small>
      {inspect(pack, task).calculations.map((c) => (
        <div key={c.id} className="rb-row">
          <small>{c.label}</small>
          <strong>
            {operand(c.left)}{" "}
            {{ add: "+", subtract: "−", multiply: "×", divide: "÷" }[c.op]}{" "}
            {operand(c.right)} = {c.value ?? "Pending"} {c.unit}
          </strong>
        </div>
      ))}
    </div>
  );
}
