"use client";
import { useRef, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  LogOut,
  UserRound,
  Camera,
  FileText,
  Mic,
  MessageSquareText,
} from "lucide-react";

import { Brand } from "./Brand";
import { ThemeSwitch } from "./ThemeSwitch";
import { Companion } from "./Companion";
import "./workspace.css";

export function SpaceHeader({
  setup = false,
  editing = false,
}: {
  setup?: boolean;
  editing?: boolean;
}) {
  return (
    <header className="space-header">
      <a className="space-brand" href={setup ? "/" : "/app"}>
        <Brand />
      </a>
      <div>
        <ThemeSwitch />
        {setup ? (
          <a href="/" className="space-link">
            Exit setup
          </a>
        ) : editing ? (
          <a href="/app" className="space-link">
            Close
          </a>
        ) : (
          <a href="/app/profile" className="space-link">
            <UserRound size={17} />
            Profile
          </a>
        )}
        {!setup && !editing && (
          <form action="/api/logout" method="post">
            <button title="Log out" aria-label="Log out">
              <LogOut size={18} />
            </button>
          </form>
        )}
      </div>
    </header>
  );
}
type Persona = {
  profession: string;
  companion: string;
  change?: (value: "Mira" | "Arin") => void;
};
export function SpaceAvatar({ profession, companion, change }: Persona) {
  const mouth = useRef({ open: 0, round: 0 });
  return (
    <div className="space-person">
      <div className="space-bust">
        <Companion
          key={profession + companion}
          profession={profession}
          mouth={mouth}
          name={companion}
        />
      </div>
      {change ? (
        <div
          role="group"
          aria-label="Choose your companion"
          className="space-switch"
        >
          {(["Mira", "Arin"] as const).map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={n === companion}
              onClick={() => change(n)}
            >
              {n}
            </button>
          ))}
        </div>
      ) : (
        <strong>
          {companion} &middot; {profession}
        </strong>
      )}
    </div>
  );
}
type Step = {
  id: string;
  title: string;
  evidenceRequired?: { type: string }[];
};
type Props = Persona & {
  name: string;
  title: string;
  label: string;
  status?: "Approved" | "Submitted" | "Changes requested" | "Ready to submit";
  description: string;
  action: string;
  link?: (cta: ReactNode) => ReactNode;
  open?: () => void;
  steps: Step[];
  progress?: Record<string, string>;
  current?: string;
  children?: ReactNode;
  disabled?: boolean;
  notice?: ReactNode;
};
export function Workspace({
  name,
  profession,
  companion,
  change,
  label,
  title,
  status,
  description,
  action,
  link,
  open,
  steps,
  progress,
  current,
  children,
  disabled,
  notice,
}: Props) {
  const done = steps.filter((s) => progress?.[s.id] === "completed").length;
  const cta = (
    <>
      {action}
      <ArrowRight size={19} />
    </>
  );
  return (
    <main className="space-shell">
      <SpaceHeader />
      <section className="space-home">
        <header className="space-greeting">
          <strong className="space-tag">{profession}</strong>
          <h1>
            {name === "Guest worker"
              ? "Welcome"
              : "Hi, " + (name.trim().split(/\s+/)[0] || "there")}
          </h1>
        </header>
        {notice}
        <div className="space-feature">
          <div className="role-intro">
            <small>{label}</small>
            {status && (
              <span
                role="status"
                data-approved={status === "Approved" || undefined}
                className="space-status"
              >
                {status}
              </span>
            )}
            <h2>{title}</h2>
            <p aria-live="polite">{description}</p>
            {link ? (
              link(cta)
            ) : (
              <button
                type="button"
                className="space-action"
                disabled={disabled}
                onClick={open}
              >
                {cta}
              </button>
            )}
          </div>
          <SpaceAvatar
            profession={profession}
            companion={companion}
            change={change}
          />
        </div>
        {!!steps.length && (
          <section className="space-list">
            <div>
              <h2>Your checklist</h2>
              <span>
                {done} of {steps.length} complete
              </span>
            </div>
            <ol>
              {steps.map((s, i) => {
                const complete = progress?.[s.id] === "completed";
                const kinds = [
                  ...new Set(s.evidenceRequired?.map((e) => e.type)),
                ];
                const Icon = kinds.includes("photo")
                  ? Camera
                  : kinds.includes("document")
                    ? FileText
                    : kinds.includes("audio")
                      ? Mic
                      : MessageSquareText;
                return (
                  <li
                    key={s.id}
                    aria-current={current === s.id ? "step" : undefined}
                  >
                    <b>
                      {complete ? (
                        <Check size={18} aria-label="Completed" />
                      ) : (
                        i + 1
                      )}
                    </b>
                    <div>
                      {s.title}
                      <small>
                        <Icon size={14} />
                        {kinds.length ? kinds.join(" + ") : "Observation"}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
        <div className="space-more">{children}</div>
      </section>
    </main>
  );
}
