"use client";
import Link from "next/link";
import { Workspace } from "./Workspace";
import { useEffect, useState } from "react";

import { loadDraft } from "@/lib/idb";
import { loadReports } from "@/lib/load-reports";
import { practiceFor } from "@/lib/organizer";
import type { Profile } from "@/lib/professions";
import type { Task } from "@/lib/types";

export function RoleHome({
  profile,
  name,
  companion,
  change,
  reviewer,
  callNumber,
}: {
  profile: Profile;
  name: string;
  companion: string;
  change: (value: "Mira" | "Arin") => void;
  reviewer?: boolean;
  callNumber?: string;
}) {
  const pack = practiceFor(profile.profession);
  const [task, set] = useState<Task>();

  useEffect(() => {
    let current = 0;
    let waiting = false;
    async function refresh() {
      const run = ++current;
      const draft = await loadDraft<Task>(pack.id).catch(() => undefined);
      if (run !== current) return;
      if (run === 1 && draft?.packVersion === pack.version) set(draft);
      const reports = await loadReports(false).catch(() => undefined);
      if (!reports && run > 1) return;
      const remote = reports?.find((r) => r.task.id === pack.id)?.task;
      if (run !== current) return;
      const latest =
        remote && remote.sharedVersion !== draft?.sharedVersion
          ? remote
          : draft;
      if (latest?.packVersion === pack.version) {
        waiting = latest.state === "Expert Review";
        set(latest);
      }
    }
    void refresh();
    const timer = window.setInterval(() => {
      if (waiting && !document.hidden && navigator.onLine) void refresh();
    }, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      current++;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [pack]);
  const done = pack.steps.filter(
    (s) => task?.stepStatus[s.id] === "completed",
  ).length;
  const next =
    pack.steps.find((s) => s.id === task?.currentStepId) ?? pack.steps[0];
  const closed = task?.state === "Reviewed" || task?.state === "Expert Review";
  const ready = done === pack.steps.length;
  const action = closed
    ? "View report"
    : ready
      ? "Review report"
      : task?.changeRequest
        ? "Fix observation"
        : task
          ? "Continue"
          : "Start";
  return (
    <Workspace
      name={profile.displayName || name}
      profession={profile.profession}
      companion={companion}
      change={change}
      label={pack.synthetic ? "Practice task" : "Organizer task"}
      title={pack.title}
      status={
        task?.state === "Reviewed"
          ? "Approved"
          : closed
            ? "Submitted"
            : task?.changeRequest
              ? "Changes requested"
              : ready
                ? "Ready to submit"
                : undefined
      }
      description={
        closed
          ? task?.state === "Reviewed"
            ? task.reviewer.remarks
              ? task.reviewer.name + " · " + task.reviewer.remarks
              : "Review complete"
            : "Submitted for expert review"
          : task?.changeRequest?.note ||
            (ready
              ? "Check your observations and evidence before submitting."
              : next.instruction)
      }
      action={closed || ready ? action : action + " with " + companion}
      link={(cta) => (
        <Link className="space-action" href="/app/copilot">
          {cta}
        </Link>
      )}
      steps={pack.steps}
      progress={task?.stepStatus}
      current={closed || ready ? undefined : next.id}
    >
      <a href="/app/organizer">All task packs</a>
      <a href="/app?view=previous">
        {profile.profession === "Doctor"
          ? "Clinical case notes"
          : profile.profession === "Maintenance technician"
            ? "Equipment inspections"
            : "Previous handovers"}
      </a>
      {reviewer && <a href="/app/review">Review inbox</a>}
      {callNumber && <a href={"tel:" + callNumber}>Call copilot</a>}
      <details>
        <summary>More options</summary>
        <div>
          <a href="/app/settings">Settings</a>
          <a href="/app/evaluation">Voice lab</a>
          <a href="/app/audit">Audit trail</a>
        </div>
      </details>
    </Workspace>
  );
}
