"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cloud, CloudOff, Languages, Wifi, WifiOff } from "lucide-react";
import { NAV, NAV_GROUPS } from "@/lib/nav";
import { LANGS, t } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";
import { cn, BUILD_STAMP } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();
  const lang = useAppStore((s) => s.voice.lang);
  const online = useAppStore((s) => s.online);
  const liveApi = useAppStore((s) => s.liveApi);
  const tasks = useAppStore((s) => s.tasks);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const active = tasks.find((x) => x.id === activeTaskId);

  const openIssues = active
    ? active.conflicts.filter((c) => !c.resolved).length +
      active.escalations.filter((e) => e.status === "open").length
    : 0;

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[250px] flex-col border-r border-line bg-surface lg:flex no-print">
      {/* brand */}
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
        <div className="relative grid h-8 w-8 place-items-center rounded-[10px] bg-primary text-primary-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_6px_rgba(37,99,235,0.4)]">
          <span className="text-[13.5px] font-bold leading-none">का</span>
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-saffron ring-2 ring-surface" />
        </div>
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[13.5px] font-semibold tracking-[-0.015em] text-fg">KAARYA</span>
            <span className="text-[13.5px] font-semibold text-primary">AI</span>
          </div>
          <div className="truncate text-[11px] text-faint">कार्य AI · Sarvam AI</div>
        </div>
      </div>

      {/* active task context */}
      {active ? (
        <Link
          href="/app/copilot"
          className="mx-2.5 mb-2 flex items-center gap-2 rounded-lg border border-line bg-bg/70 px-2 py-1.5 transition-colors hover:border-line-strong"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-primary-soft text-[10.5px] font-bold text-primary tnum">
            {active.code.split("-")[1]}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11.5px] font-medium text-fg">
              {active.title.split("—")[0].trim()}
            </span>
            <span className="block truncate text-[10px] text-faint">{active.code}</span>
          </span>
          <span
            className={cn(
              "h-1.5 w-1.5 shrink-0 rounded-full",
              active.state === "Reviewed"
                ? "bg-success"
                : active.state === "Expert Review"
                  ? "bg-saffron"
                  : "bg-primary",
            )}
          />
        </Link>
      ) : null}

      {/* nav */}
      <nav className="flex-1 overflow-y-auto scroll-thin px-2 pb-2">
        {NAV_GROUPS.map((group) => {
          const items = NAV.filter((n) => n.group === group.id);
          if (!items.length) return null;
          return (
            <div key={group.id} className={cn(group.label && "mt-3")}>
              {group.label ? (
                <div className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint/90">
                  {group.label}
                </div>
              ) : null}
              {items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href || (item.href !== "/app" && pathname.startsWith(item.href));
                const badge =
                  item.key === "validation" && openIssues > 0
                    ? openIssues
                    : item.key === "review"
                      ? tasks.filter((x) => x.escalations.some((e) => e.status === "open")).length || undefined
                      : undefined;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group relative mb-0.5 flex items-center gap-2.5 rounded-lg py-[7px] pl-2.5 pr-2 text-[13px] font-medium transition-colors",
                      isActive
                        ? "rail-active bg-primary-soft text-primary"
                        : "text-muted hover:bg-bg hover:text-fg",
                    )}
                  >
                    <Icon
                      size={14.5}
                      strokeWidth={isActive ? 2.2 : 1.9}
                      className={isActive ? "text-primary" : "text-faint group-hover:text-muted"}
                    />
                    <span className="flex-1 truncate">{t(item.key, lang)}</span>
                    {badge ? (
                      <span
                        className={cn(
                          "grid h-[16px] min-w-[16px] place-items-center rounded-full px-1 text-[10.5px] font-semibold tnum",
                          item.key === "validation"
                            ? "bg-critical/12 text-critical"
                            : "bg-saffron-soft text-[#9a3412] dark:text-saffron",
                        )}
                      >
                        {badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* footer */}
      <div className="border-t border-line px-2.5 py-2.5">
        <div className="mb-2 flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-primary/18 to-violet/12 text-[11px] font-bold text-primary ring-1 ring-primary/15">
            RK
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-semibold text-fg">Ravi Kumar</div>
            <div className="truncate text-[10.5px] text-faint">W-2291 · Field technician</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-muted">
          <span className="flex items-center gap-1">
            <Languages size={10} className="text-faint" />
            {LANGS.find((l) => l.code === lang)?.native ?? lang}
          </span>
          <span className="flex items-center gap-1">
            {online ? <Wifi size={10} className="text-success" /> : <WifiOff size={10} className="text-warning" />}
            {online ? "Synced" : "Offline queue"}
          </span>
          <span className="flex items-center gap-1">
            {liveApi ? <Cloud size={10} className="text-success" /> : <CloudOff size={10} className="text-faint" />}
            {liveApi ? "Live API" : "Demo"}
          </span>
        </div>

        <div className="mt-2 truncate border-t border-line pt-1.5 font-mono text-[9.5px] text-faint/80">
          {BUILD_STAMP}
        </div>
      </div>
    </aside>
  );
}
