"use client";
import { Moon, Sun } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

export function ThemeSwitch() {
  const dark = useAppStore(s => s.theme === "dark");
  const setTheme = useAppStore(s => s.setTheme);
  const label = dark ? "Use light mode" : "Use dark mode";
  return <button type="button" className="theme-switch" aria-label={label} title={label}
    onClick={() => setTheme(dark ? "light" : "dark")}>
    {dark ? <Sun size={20}/> : <Moon size={20}/>}
  </button>;
}
