"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { MobileNav } from "./MobileNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showFab = !pathname.startsWith("/app/copilot");

  return (
    <div className="min-h-screen bg-bg">
      <div className="brand-rule fixed inset-x-0 top-0 z-40 h-[2px]" aria-hidden />
      <Sidebar />
      <div className="lg:pl-[248px]">
        <TopBar />
        <main className="mx-auto w-full max-w-[1500px] px-4 pb-24 pt-4 lg:px-6 lg:pb-10">{children}</main>
      </div>
      <MobileNav />

      {showFab ? (
        <Link
          href="/app/copilot"
          aria-label="Open voice copilot"
          className="fixed bottom-[74px] right-4 z-30 grid h-12 w-12 place-items-center rounded-full bg-primary text-primary-fg shadow-pop transition-transform hover:scale-105 lg:bottom-6 lg:right-6 no-print"
        >
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-primary/40" />
          <AudioLines size={19} />
        </Link>
      ) : null}
    </div>
  );
}
