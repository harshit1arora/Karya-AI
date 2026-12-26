"use client";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { loadReports } from "@/lib/load-reports";
import { acceptRemote } from "@/lib/report-policy";
import { putBlob } from "@/lib/idb";
import type { Task } from "@/lib/types";
import {Assignment} from "../Assignment";
import {organizerPacks} from "@/lib/organizer";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Home,
  ClipboardList,
  Mic,
  UserRound,
  Settings,
  LogOut,
  FlaskConical,
  History,
} from "lucide-react";
import { RoleHome } from "../RoleHome";
import { practiceFor } from "@/lib/organizer";
import { RoleArea } from "../RoleArea";
import { TASK_PACK } from "@/lib/taskpack";
import { Brand } from "@/components/Brand";
import { useAppStore } from "@/store/useAppStore";
import type { Profile } from "@/lib/worker-profile";
import { WorkProfile } from "../WorkerGuide";
export {WorkProfile};
const languages = {
  English: "en-IN",
  Hindi: "hi-IN",
  Tamil: "ta-IN",
  Telugu: "te-IN",
  Bengali: "bn-IN",
  Marathi: "mr-IN",
  Gujarati: "gu-IN",
  Kannada: "kn-IN",
  Malayalam: "ml-IN",
  Punjabi: "pa-IN",
} as const;
export function AppShell({
  children,
  name,
  profile,
  id,
  callNumber,
  reviewer,
}: {
  callNumber?: string;
  reviewer: boolean;
  children: React.ReactNode;
  name: string;
  profile: Profile;
  id: string;
}) {
  const path = usePathname();
  const connected = !!process.env.NEXT_PUBLIC_BACKEND_URL;
  const params=useSearchParams();
  const [selection,choose]=useState<{role:string,id:string}>();
  const selectPack=(id:string)=>choose({role:profile.profession,id});
  const packId=selection?.role===profile.profession?selection.id:practiceFor(profile.profession).id;
  const home=!connected&&(path==="/app"||path==="/app/tasks")&&params.get("view")!=="previous";
  const [legacy,setLegacy]=useState(params.get("view")==="previous");
  const [companion,setCompanion]=useState(profile.character);
  useEffect(()=>{setLegacy(params.get("view")==="previous");},[path,params]);
  useEffect(()=>{if(path!=="/app/copilot")choose(undefined)},[path]);
  useEffect(()=>{setCompanion(profile.character)},[profile.character]);
  const pack=organizerPacks.find(row=>row.id===packId);
  useEffect(() => {
    const key = "karya-profile-applied-" + id;
    const version = JSON.stringify([profile.language, profile.input]);
    if (localStorage.getItem(key) === version) return;
    useAppStore.getState().setVoice({
      lang: languages[profile.language as keyof typeof languages],
      voiceFirst: profile.input === "Speak a note",
    });
    localStorage.setItem(key, version);
  }, [id, profile]);
  const booted = useAppStore((s) => s.booted && s.hydratedImages);
  useEffect(() => {
    if (!booted || connected || path==="/app/live" || profile.profession !== "Maintenance technician") return;
    let stopped = false,
      loading = false;
    const tags = new Map<string, string>();
    async function sync() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const snapshot = new Map(
          useAppStore.getState().tasks.map((t) => [t.id, t.sharedVersion]),
        );
        const rows = (await loadReports(false, tags)).filter(
          (r) => r.task.packId === TASK_PACK.id,
        );
        if (stopped) return;
        for (const { task } of rows)
          for (const e of task.evidence)
            if (e.dataUrl) void putBlob(e.id, e.dataUrl);
        useAppStore.setState((s) => {
          const tasks = s.tasks.slice();
          let changed = false;
          for (const { task } of rows) {
            const i = tasks.findIndex((t) => t.id === task.id);
            if (i < 0) {
              tasks.push(task);
              changed = true;
            } else if (snapshot.get(task.id) !== tasks[i].sharedVersion) {
              tags.clear();
              continue;
            } else if (
              acceptRemote(tasks[i], task) &&
              (tasks[i].sharedVersion !== task.sharedVersion ||
                !tasks[i].changeRequest)
            ) {
              tasks[i] = task;
              changed = true;
            }
          }
          return changed ? { tasks } : s;
        });
      } catch {
        console.warn("Report sync failed. Retrying on focus.");
      } finally {
        loading = false;
      }
    }
    void sync();
    const timer = setInterval(sync, 60000);
    window.addEventListener("focus", sync);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [booted, connected, id, path, profile.profession]);
  if(path==="/app/copilot"&&pack&&!legacy){
    return <WorkProfile.Provider value={profile}><main>
      <Assignment key={pack.id} pack={pack} bot={companion==="Arin"?"Arin":"Mira"}
        back={()=>setLegacy(true)}
        studio={{selectPack,changeCompanion:setCompanion,alternate:profile.profession==="Doctor"?"Case notes":"My assignment",voice:profile.voice}}/>
    </main></WorkProfile.Provider>
  }
  if (home || path==="/app/settings" || path==="/app/review" || path==="/app/profile" || path==="/app/live") {
    return <WorkProfile.Provider value={profile}>
      {home ? <RoleHome key={profile.profession} profile={profile} name={name} companion={companion} change={setCompanion} callNumber={callNumber} reviewer={reviewer}/> : children}
    </WorkProfile.Provider>
  }
  const scoped =
    profile.profession !== "Maintenance technician" &&
    !["/app/profile", "/app/settings", "/app/review", "/app/live", "/app/organizer"].includes(path);
  const pages = connected ? [
    { href: "/app/live", label: "Assignments", icon: ClipboardList },
    { href: "/app/profile", label: "Profile", icon: UserRound },
  ] : [
    { href: "/app", label: "Home", icon: Home },
    { href: "/app/organizer",label:"Task packs",icon:ClipboardList },
    { href: "/app/tasks", label: "Tasks", icon: ClipboardList },
    { href: "/app/copilot", label: "Copilot", icon: Mic },
    { href: "/app/evaluation", label: "Voice lab", icon: FlaskConical },
    { href: "/app/audit", label: "Audit trail", icon: History },
    { href: "/app/profile", label: "Profile", icon: UserRound },
    { href: "/app/settings", label: "Settings", icon: Settings },
  ];
  return (
    <div className="worker-layout">
      {!(scoped && profile.profession === "Doctor") && (
        <aside className="worker-side">
          <Link className="side-brand" href="/app">
            <Brand />
          </Link>
          <Link className="side-person" href="/app/profile">
            <span>{name.slice(0, 1)}</span>
            <strong>{name}</strong>
          </Link>
          <nav aria-label="Worker pages">
            {reviewer && !connected && <Link href="/app/review">Review inbox</Link>}
            {pages.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? "page" : undefined}
              >
                <Icon size={19} />
                {label}
              </Link>
            ))}
          </nav>
          <ThemeSwitch/>
          <form method="post" action="/api/logout">
            <button>
              <LogOut size={17} />
              Log out
            </button>
          </form>
        </aside>
      )}
      <main className="worker-content">
        <WorkProfile.Provider value={profile}>
          {path==="/app/copilot"&&legacy&&profile.profession!=="Doctor"&&<button onClick={()=>setLegacy(false)}>Open organizer checklist</button>}
          {scoped ? (
            <RoleArea
              openChecklist={path==="/app/copilot"?()=>setLegacy(false):undefined}
              companion={path==="/app/copilot"?companion:undefined}
              onSwitch={setCompanion}
              reviewer={reviewer}
              key={profile.profession}
              name={name}
              profile={profile}
              path={path}
              callNumber={callNumber}
            />
          ) : (
            children
          )}
        </WorkProfile.Provider>
      </main>
    </div>
  );
}
