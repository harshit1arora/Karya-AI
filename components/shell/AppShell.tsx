"use client";

import type { Task } from "@/lib/types";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ClipboardList, Mic, UserRound, Settings, LogOut } from "lucide-react";
import { Brand } from "@/components/Brand";
import { useAppStore } from "@/store/useAppStore";
import type { Profile } from "@/lib/worker-profile";

const languages = { English: "en-IN", Hindi: "hi-IN", Tamil: "ta-IN", Telugu: "te-IN" } as const;

export function AppShell({ children, name, profile, id, reviewer }: {
  reviewer: boolean; children: React.ReactNode; name: string; profile: Profile; id: string;
}) {
  const path = usePathname();
  const booted = useAppStore((s) => s.booted);
  const connected = path.startsWith("/app/live");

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

  useEffect(() => {
    if (!booted || connected) return;
    let stopped = false;
    let loading = false;
    async function sync() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const response = await fetch("/api/reports", { cache: "no-store" });
        if (!response.ok) return;
        const rows: { task: Task }[] = await response.json();
        if (stopped) return;
        useAppStore.setState((state) => {
          const tasks = state.tasks.slice();
          let changed = false;
          for (const { task } of rows) {
            const index = tasks.findIndex((item) => item.id === task.id);
            if (index < 0) { tasks.push(task); changed = true; }
            else if (tasks[index].sharedVersion !== task.sharedVersion &&
                     (!tasks[index].sharedVersion || tasks[index].updatedAt <= task.updatedAt)) {
              tasks[index] = task;
              changed = true;
            }
          }
          return changed ? { tasks } : state;
        });
      } catch { /* Keep the local demo available if reports cannot load. */ }
      finally { loading = false; }
    }
    void sync();
    const timer = setInterval(sync, 12000);
    window.addEventListener("focus", sync);
    return () => { stopped = true; clearInterval(timer); window.removeEventListener("focus", sync); };
  }, [booted, connected, id, path]);

  if (connected) {
    return <div className="worker-layout">
      <aside className="worker-side">
        <Link className="side-brand" href="/app/live"><Brand /></Link>
        <Link className="side-person" href="/app/profile"><span>{name.slice(0, 1)}</span><strong>{name}</strong></Link>
        <nav aria-label="Workspace pages">
          <Link href="/app/live" aria-current="page"><ClipboardList size={19} /> Connected workspace</Link>
          <Link href="/app/profile"><UserRound size={19} /> Profile</Link>
        </nav>
        <form method="post" action="/api/logout"><button><LogOut size={17} /> Log out</button></form>
      </aside>
      <main className="worker-content">{children}</main>
    </div>;
  }

  const pages = [
    { href: "/app", label: "Home", icon: Home },
    { href: "/app/tasks", label: "Tasks", icon: ClipboardList },
    { href: "/app/copilot", label: "Checklist", icon: Mic },
    { href: "/app/profile", label: "Profile", icon: UserRound },
    { href: "/app/settings", label: "Settings", icon: Settings },
  ];
  return <div className="worker-layout">
    <aside className="worker-side">
      <Link className="side-brand" href="/app"><Brand /></Link>
      <Link className="side-person" href="/app/profile"><span>{name.slice(0, 1)}</span><strong>{name}</strong></Link>
      <nav aria-label="Worker pages">
        {reviewer && <Link href="/app/review">Review inbox</Link>}
        {pages.map(({ href, label, icon: Icon }) =>
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
            <Icon size={19} />{label}
          </Link>)}
        <Link href="/app/live"><ClipboardList size={19} /> Connected workspace</Link>
      </nav>
      <form method="post" action="/api/logout"><button><LogOut size={17} />Log out</button></form>
    </aside>
    <main className="worker-content">{children}</main>
  </div>;
}
