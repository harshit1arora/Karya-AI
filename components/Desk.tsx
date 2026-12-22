"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Phone } from "lucide-react";
import type { Profile } from "@/lib/professions";
import { professionOf } from "@/lib/professions";
import { jobs, prompts, nextAction } from "@/lib/assignments";
import type { Task } from "@/lib/types";
import { getPack } from "@/lib/taskpack";
export function Desk({
  profile,
  name,
  task,
  callNumber,
  onStart,
  list = false,
}: {
  profile: Profile;
  name: string;
  task?: Task;
  callNumber?: string;
  onStart?: () => void;
  list?: boolean;
}) {
  const [angle, turn] = useState(0);
  const role = professionOf(profile.profession),
    job = jobs[role],
    pump = job.key === "pump";
  const index = pump
    ? getPack(task?.packId ?? "").steps.findIndex(
        (s) => s.id === task?.currentStepId,
      )
    : Math.max(0, Number(task?.currentStepId.slice(1) ?? 1) - 1);
  const total = pump ? 8 : 4;
  const closed = task && ["Expert Review", "Reviewed"].includes(task.state);
  const prompt = pump && task ? getPack(task.packId).steps[index] : undefined;
  const next = prompt
    ? profile.language === "Hindi"
      ? prompt.titleHi
      : prompt.title
    : prompts(job)[index];
  const done = task
    ? Object.values(task.stepStatus).filter((s) => s === "completed").length
    : 0;
  return (
    <div className="desk">
      {!list && (
        <header>
          <div>
            <Link href="/app/profile">{role} · Edit profile</Link>
            <h1>Hello, {name.split(" ")[0]}</h1>
          </div>
          <button
            className="portrait"
            type="button"

            aria-label={"Turn " + role + " avatar"}
            onClick={() => turn((angle + 1) % 3)}
          >
            <img
              width="340"
              height="340"
              src={"/workers/" + job.key + "-" + angle + ".webp"}
              alt={role + " avatar"}
            />
          </button>
        </header>
      )}
      <article>
        <small>
          {closed
            ? task.state === "Reviewed"
              ? "Reviewed"
              : "Awaiting expert review"
            : task?.changeRequest
              ? "Changes requested"
              : "Practice assignment"}{" "}
          · {task?.site ?? job.site}
        </small>
        <h2>{task?.title ?? job.title}</h2>
        {!closed && (
          <>
            <progress value={done} max={total} />
            <small>
              {done} of {total} steps done
            </small>
          </>
        )}
        <p>
          {closed
            ? task.reviewer.remarks ||
              (task.state === "Reviewed"
                ? "Review complete."
                : "Your report is with the reviewer. No action needed.")
            : task?.changeRequest?.note ||
              (pump && done === total
                ? "Check the evidence before you submit."
                : next)}
        </p>
        {!closed &&
          !pump &&
          (role === "Doctor" || profile.guidance !== "Keep it brief") && (
            <p className="hint">{job.hint}</p>
          )}
        <Link
          className="worker-button"
          href={
            pump && done === total
              ? "/app/dossiers/" + task?.id
              : "/app/copilot"
          }
          onClick={onStart}
        >
          {pump
            ? done === total
              ? "Review report"
              : done
                ? "Continue"
                : "Start"
            : nextAction(task)}{" "}
          <ArrowRight size={18} />
        </Link>
      </article>
      {!list && (
        <footer>
          <Link href="/app/tasks">My tasks</Link>
          {callNumber && (
            <a href={"tel:" + callNumber}>
              <Phone size={16} /> Call copilot
            </a>
          )}
        </footer>
      )}
    </div>
  );
}
