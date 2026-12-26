"use client";
import { KitPreview } from "./Companion";
import { useState } from "react";
import { workspaceId } from "@/lib/workspace-key";
import "./companion-switch.css";

const key = "kaarya:sarvam:" + workspaceId;
// Both workspaces are mounted after client hydration. Storage is optional.
export function useSessionVoice(ready: boolean) {
  const [enabled, change] = useState(() => {
    try {
      return workspaceId !== "guest" && sessionStorage.getItem(key) === "on";
    } catch {
      return false;
    }
  });
  function toggle(next: boolean) {
    change(next);
    if (workspaceId === "guest") return;
    try {
      if (next) sessionStorage.setItem(key, "on");
      else sessionStorage.removeItem(key);
    } catch {
      /* Keep the in-memory choice. */
    }
  }
  return [ready && enabled, toggle] as const;
}

export function CompanionSwitch({
  profession,
  active,
  disabled,
  onChange,
}: {
  profession?: string;
  active: string;
  disabled: boolean;
  onChange: (name: "Mira" | "Arin") => void;
}) {
  return (
    <nav className="companionSwitch" aria-label="Choose companion">
      {(["Mira", "Arin"] as const).map((name) => (
        <button
          type="button"
          key={name}
          disabled={disabled}
          aria-pressed={active === name}
          onClick={() => {
            if (active !== name) onChange(name);
          }}
        >
          <KitPreview name={name} profession={profession} />
          {name}
        </button>
      ))}
    </nav>
  );
}
