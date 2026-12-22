"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, TriangleAlert, XCircle } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { cn } from "@/lib/utils";

function applyTheme(theme: "light" | "dark") {
  const el = document.documentElement;
  el.classList.toggle("dark", theme === "dark");
  el.style.colorScheme = theme;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const boot = useAppStore((s) => s.boot);
  const theme = useAppStore((s) => s.theme);
  const voice = useAppStore((s) => s.voice);
  const toast = useAppStore((s) => s.toast);
  const clearToast = useAppStore((s) => s.clearToast);
  const pathname = usePathname();

  useEffect(() => {
    try {
      const saved = localStorage.getItem("karya-display-theme");
      if (saved === "dark" || saved === "light") useAppStore.getState().setTheme(saved);
      else useAppStore.setState({theme:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"});
    } catch {}
    void boot();
  }, [boot]);

  useEffect(() => {
    applyTheme(theme);
    document.querySelectorAll('meta[name="theme-color"]').forEach(el=>el.setAttribute("content",theme==="dark"?"#1a1a20":"#ffffff"));
  }, [theme]);

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.largeText = String(voice.largeText);
    el.dataset.contrast = String(voice.highContrast);
    el.dataset.reducedMotion = String(voice.reducedMotion);
  }, [voice.largeText, voice.highContrast, voice.reducedMotion]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => clearToast(), 3200);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return (
    <>
      {children}
      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 no-print"
            role="status"
            aria-live="polite"
          >
            <div
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[13.5px] font-medium shadow-pop backdrop-blur",
                toast.tone === "ok" && "border-success/30 bg-success-soft text-success",
                toast.tone === "warn" && "border-warning/30 bg-warning-soft text-warning",
                toast.tone === "bad" && "border-critical/30 bg-critical-soft text-critical",
                toast.tone === "info" && "border-line bg-surface text-fg",
              )}
            >
              {toast.tone === "ok" ? <CheckCircle2 size={14} /> : null}
              {toast.tone === "warn" ? <TriangleAlert size={14} /> : null}
              {toast.tone === "bad" ? <XCircle size={14} /> : null}
              {toast.tone === "info" ? <Info size={14} /> : null}
              {toast.text}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
