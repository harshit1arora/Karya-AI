"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MOBILE_NAV } from "@/lib/nav";
import { t } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const pathname = usePathname();
  const lang = useAppStore((s) => s.voice.lang);

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden no-print"
    >
      <div className="flex items-stretch">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href !== "/app" && pathname.startsWith(item.href));
          const isCopilot = item.key === "copilot";
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className="flex flex-1 flex-col items-center gap-1 py-2"
            >
              <span
                className={cn(
                  "grid place-items-center rounded-lg transition-colors",
                  isCopilot ? "h-9 w-9 -mt-3 bg-primary text-primary-fg shadow-pop" : "h-7 w-7",
                  isActive && !isCopilot ? "text-primary" : !isCopilot ? "text-faint" : "",
                )}
              >
                <Icon size={isCopilot ? 17 : 16} />
              </span>
              <span
                className={cn(
                  "text-[10.5px] font-medium leading-none",
                  isActive ? "text-primary" : "text-faint",
                )}
              >
                {t(item.key, lang)}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
