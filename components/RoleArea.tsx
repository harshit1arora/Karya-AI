"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Doctor } from "./Doctor";
import { Desk } from "./Desk";
import { Handover } from "./Handover";
import type { Profile } from "@/lib/professions";
import { professionOf } from "@/lib/professions";
import { jobs } from "@/lib/assignments";
import { loadDraft, saveDraft } from "@/lib/idb";
import { loadReports } from "@/lib/load-reports";
import { blankHandover } from "@/lib/handover";
import type { Task } from "@/lib/types";
export function RoleArea({
  name,
  profile,
  path,
  callNumber,
  reviewer, openChecklist,companion,onSwitch,
}: {
  openChecklist?:()=>void;
  companion?:Profile["character"];
  onSwitch?:(name:"Mira"|"Arin")=>void;
  name: string;
  profile: Profile;
  path: string;
  callNumber?: string;
  reviewer?: boolean;
}) {
  const job = jobs[professionOf(profile.profession)],
    key = job.key === "clinic" ? "practice-consult" : "handover-" + job.key;
  const [task, setTask] = useState<Task>(),
    [ready, setReady] = useState(false),
    [error, show] = useState("");
  const current = useRef<Task | undefined>(undefined);
  async function save(t: Task, requireDraft = false) {
    // A confirmed note must be durable before the conversation advances.
    // A server-accepted report, however, is authoritative even without a cache.
    if (requireDraft && !(await saveDraft(key, t)))
      throw Error("Draft unavailable");
    current.current = t;
    setTask(t);
    if (!requireDraft && !(await saveDraft(key, t)))
      show("This browser could not save the draft. Keep this page open.");
    else show((message) => (message.startsWith("This browser") ? "" : message));
  }
  useEffect(() => {
    let stopped = false,
      busy = false;
    const tags = new Map<string, string>();
    async function sync() {
      if (busy || stopped || document.hidden) return;
      busy = true;
      const snapshot = current.current;
      try {
        const rows = await loadReports(false, tags);
        if (stopped) return;
        if (current.current !== snapshot) {
          tags.clear();
          return;
        }
        const remote = rows.find((r) => r.task.id === key)?.task;
        if (remote && remote.sharedVersion !== snapshot?.sharedVersion)
          await save(remote);
        show((e) => (e.startsWith("Status") ? "" : e));
      } catch {
        if (!stopped) show("Status could not refresh. Check your connection.");
      } finally {
        busy = false;
      }
    }
    void loadDraft<Task>(key).then((t) => {
      if (stopped) return;
      if (t?.id === key) {
        current.current = t;
        setTask(t);
      }
      setReady(true);
      void sync();
    });
    const timer = setInterval(sync, job.key === "clinic" ? 15000 : 60000);
    window.addEventListener("focus", sync);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [key]);
  if (!ready) return <p>Loading your assignment…</p>;
  if (job.key === "clinic")
    return (
      <Doctor
        reviewer={reviewer} openChecklist={openChecklist} onSwitch={onSwitch}
        profile={companion?{...profile,character:companion}:profile}
        task={task}
        save={save}
        error={error}
      />
    );
  const landing = path === "/app" || path === "/app/tasks";
  return (
    <>
      {error && <p role="status">{error}</p>}
      {landing ? (
        <Desk
          profile={profile}
          name={name}
          task={task}
          list={path !== "/app"}
          callNumber={callNumber}
        />
      ) : (
        <>
          <Link href="/app">← My dashboard</Link>
          <Handover
            task={task ?? blankHandover(job)}
            job={job}
            profile={profile}
            save={save}
          />
        </>
      )}
    </>
  );
}
