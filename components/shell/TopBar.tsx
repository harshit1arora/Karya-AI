"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bell,
  ChevronRight,
  FlaskConical,
  Languages,
  Moon,
  ShieldCheck,
  Sun,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui";
import { LANGS, t } from "@/lib/i18n";
import { NAV } from "@/lib/nav";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/types";

const ROLES: Array<{ id: Role; label: string; icon: React.ElementType; hint: string }> = [
  { id: "worker", label: "Worker", icon: Wrench, hint: "Frontline worker view" },
  { id: "reviewer", label: "Reviewer", icon: ShieldCheck, hint: "Qualified professional view" },
  { id: "evaluator", label: "Evaluator", icon: FlaskConical, hint: "Judge / evaluator view" },
];

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const lang = useAppStore((s) => s.voice.lang);
  const setLang = useAppStore((s) => s.setLang);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const role = useAppStore((s) => s.role);
  const setRole = useAppStore((s) => s.setRole);
  const online = useAppStore((s) => s.online);
  const tasks = useAppStore((s) => s.tasks);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const active = tasks.find((x) => x.id === activeTaskId);

  const current = NAV.find(
    (n) => n.href === pathname || (n.href !== "/app" && pathname.startsWith(n.href)),
  );
  const openEscalations = tasks.reduce(
    (a, x) => a + x.escalations.filter((e) => e.status === "open").length,
    0,
  );

  return (
    <header className="appbar sticky top-0 z-20 border-b border-line bg-surface/80 backdrop-blur-xl no-print">
      <div className="flex h-[52px] items-center gap-3 px-4 lg:px-6">
        {/* breadcrumb */}
        <div className="flex min-w-0 items-center gap-1.5 text-[12.5px]">
          <Link href="/app" className="font-medium text-faint transition-colors hover:text-fg">
            KAARYA
          </Link>
          <ChevronRight size={11} className="shrink-0 text-faint/70" />
          <span className="truncate font-semibold text-fg">{current ? t(current.key, lang) : "Workspace"}</span>
          {active ? (
            <>
              <span className="mx-0.5 hidden text-faint/50 sm:inline">/</span>
              <span className="hidden items-center gap-1.5 truncate text-muted sm:flex">
                <span className="font-mono text-[11.5px] text-faint">{active.code}</span>
                <span className="max-w-[220px] truncate">{active.title}</span>
              </span>
            </>
          ) : null}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {/* role segmented control */}
          <div className="hidden items-center rounded-lg border border-line bg-bg p-[3px] md:flex">
            {ROLES.map((r) => {
              const Icon = r.icon;
              const on = role === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => {
                    setRole(r.id);
                    if (r.id === "reviewer") router.push("/app/review");
                    if (r.id === "evaluator") router.push("/app/evaluation");
                  }}
                  title={r.hint}
                  className={cn(
                    "relative flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium transition-colors",
                    on ? "text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {on ? (
                    <motion.span
                      layoutId="role-pill"
                      className="absolute inset-0 rounded-md bg-surface shadow-[0_1px_2px_rgba(11,17,32,0.08)]"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  ) : null}
                  <Icon size={11.5} className="relative" />
                  <span className="relative hidden lg:inline">{r.label}</span>
                </button>
              );
            })}
          </div>

          <span className="mx-0.5 hidden h-5 w-px bg-line md:block" />

          {/* language */}
          <div className="relative">
            <Languages
              size={12}
              className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-faint"
            />
            <select
              aria-label="Interface language"
              value={lang}
              onChange={(e) => setLang(e.target.value as typeof lang)}
              className="h-8 appearance-none rounded-lg border border-line bg-surface pl-6.5 pr-1.5 text-[12px] font-medium text-fg transition-colors hover:border-line-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
            >
              {LANGS.filter((l) => l.configured).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
          </div>

          <div
            role="group"
            aria-label="Colour theme"
            className="flex items-center rounded-lg border border-line bg-bg p-[3px]"
          >
            {([
              { id: "light" as const, icon: Sun, label: "Light" },
              { id: "dark" as const, icon: Moon, label: "Dark" },
            ]).map((t) => {
              const Icon = t.icon;
              const on = theme === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  aria-pressed={on}
                  title={`${t.label} mode`}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium transition-colors",
                    on ? "bg-surface text-fg shadow-[0_1px_2px_rgba(10,15,26,0.1)]" : "text-muted hover:text-fg",
                  )}
                >
                  <Icon size={12.5} />
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => router.push("/app/review")}
            className="relative grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-bg hover:text-fg"
            aria-label={`Notifications, ${openEscalations} open escalations`}
          >
            <Bell size={14} />
            {openEscalations > 0 ? (
              <span className="absolute right-1 top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-critical px-0.5 text-[9.5px] font-bold text-white ring-2 ring-surface">
                {openEscalations}
              </span>
            ) : null}
          </button>

          <Badge tone={online ? "success" : "warning"} dot className="ml-0.5 hidden sm:inline-flex">
            {online ? "Online" : "Offline"}
          </Badge>
        </div>
      </div>
    </header>
  );
}
