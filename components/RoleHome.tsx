"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Companion } from "./Companion";
import { loadDraft } from "@/lib/idb";
import { loadReports } from "@/lib/load-reports";
import { practiceFor } from "@/lib/organizer";
import type { Profile } from "@/lib/professions";
import type { Task } from "@/lib/types";
import "./role-home.css";

export function RoleHome({
  profile,
  name,
  companion,
  change,
  callNumber,
}: {
  profile: Profile;
  name: string;
  companion: string;
  change: (value: "Mira" | "Arin") => void;
  callNumber?: string;
}) {
  const pack = practiceFor(profile.profession);
  const [task, set] = useState<Task>();
  const mouth = useRef({ open: 0, round: 0 });
  useEffect(() => {
    let current = 0;
    async function refresh() {
      const run = ++current;
      const draft = await loadDraft<Task>(pack.id).catch(() => undefined);
      if (run !== current) return;
      if (draft?.packVersion === pack.version) set(draft);
      const remote = (await loadReports(false).catch(() => [])).find(
        (r) => r.task.id === pack.id,
      )?.task;
      if (
        run === current &&
        remote &&
        remote.sharedVersion !== draft?.sharedVersion
      )
        set(remote);
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      current++;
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
    <section className="role-home">
      <header>
        <div>
          <strong>{profile.profession}</strong>
          <h1>
            Hi,{" "}
            {(profile.displayName || name || "there").trim().split(/\s+/)[0]}
          </h1>
        </div>
        <Link href="/app/profile">Edit profile</Link>
      </header>
      <div className="role-focus">
        <div className="role-intro">
          <strong>{pack.synthetic ? "Practice task" : "Organizer task"}</strong>
          <h2>{pack.title}</h2>
          <p>
            {closed
              ? task?.state === "Reviewed"
                ? "Review complete"
                : "Submitted for expert review"
              : task?.changeRequest?.note ||
                (ready
                  ? "Check your observations and evidence before submitting."
                  : next.instruction)}
          </p>
          <Link href="/app/copilot">
            {action} with {companion} <ArrowRight size={20} />
          </Link>
        </div>
        <div className="role-model">
          <Companion
            profession={profile.profession}
            mouth={mouth}
            name={companion}
          />
          <div>
            {(["Mira", "Arin"] as const).map((n) => (
              <button
                key={n}
                aria-pressed={n === companion}
                onClick={() => change(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>
      <header>
        <h2>Your checklist</h2>
        <span>
          {done} of {pack.steps.length} complete
        </span>
      </header>
      <ol>
        {pack.steps.map((s, i) => {
          const complete = task?.stepStatus[s.id] === "completed";
          return (
            <li
              key={s.id}
              aria-current={
                !closed && !ready && next === s ? "step" : undefined
              }
            >
              <b>
                {complete ? <Check aria-label="Completed" size={17} /> : i + 1}
              </b>
              <div>
                {s.title}
                <small>
                  {s.evidenceRequired
                    ?.map((e) =>
                      e.type === "document"
                        ? "Document"
                        : e.type === "photo"
                          ? "Photo"
                          : "Audio",
                    )
                    .join(" + ") || "Observation"}
                </small>
              </div>
            </li>
          );
        })}
      </ol>
      <footer>
        <Link href="/app?view=previous">
          {profile.profession === "Doctor"
            ? "Clinical case notes"
            : profile.profession === "Maintenance technician"
              ? "Equipment inspections"
              : "Previous handovers"}
        </Link>
        <Link href="/app/organizer">All task packs</Link>
        {callNumber && <a href={"tel:" + callNumber}>Call copilot</a>}
      </footer>
    </section>
  );
}
