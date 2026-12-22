"use client";
import { Desk } from "./Desk";
import { pumpNext } from "@/lib/assignments";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import type { Profile } from "@/lib/professions";
export function WorkerHome({
  name,
  profile,
  callNumber,
}: {
  name: string;
  profile: Profile;
  callNumber?: string;
}) {
  const { tasks, activeTaskId, setActiveTask, booted, voice } = useAppStore();

  if (profile.profession !== "Maintenance technician")
    return <Desk profile={profile} name={name} callNumber={callNumber} />;
  const reports = tasks.filter(
    (t) => t.sharedVersion && ["Expert Review", "Reviewed"].includes(t.state),
  );
  const task = pumpNext(tasks, activeTaskId);
  return (
    <>
      {task ? (
        <Desk
          profile={profile}
          name={name}
          task={task}
          callNumber={callNumber}
          onStart={() => setActiveTask(task.id)}
        />
      ) : (
        <h1>{booted ? "No open assignments" : "Loading your assignment"}</h1>
      )}
      {!!reports.length && (
        <div className="desk">
          <details>
            <summary>Submitted reports ({reports.length})</summary>
            {reports.map((t) => (
              <p key={t.id}>
                <Link href={"/app/dossiers/" + t.id}>
                  {t.title} -{" "}
                  {t.state === "Reviewed" ? "Reviewed" : "Awaiting review"}
                </Link>
              </p>
            ))}
          </details>
        </div>
      )}
    </>
  );
}
