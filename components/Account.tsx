"use client";
import { useState, type ReactNode } from "react";
import {
  Eye,
  EyeOff,
  UserRound,
  SlidersHorizontal,
  LogOut,
} from "lucide-react";
import { SpaceHeader, SpaceAvatar } from "./Workspace";
import type { Profile } from "@/lib/professions";
import "./account.css";

export function AccountFrame({
  settings = false,
  profile,
  name,
  children,
  dirty = false,
}: {
  settings?: boolean;
  profile: Partial<Profile>;
  name: string;
  children: ReactNode;
  dirty?: boolean;
}) {
  return (
    <div
      className="space-shell ka-account"
      onClickCapture={(event) => {
        if (
          dirty &&
          event.target instanceof Element &&
          event.target.closest(".space-header a") &&
          !confirm("Leave without saving your profile changes?")
        )
          event.preventDefault();
      }}
    >
      <SpaceHeader editing />
      <div className="ka-frame">
        <aside>
          <div className="ka-person">
            <SpaceAvatar
              companion={profile.character || "Mira"}
              profession={profile.profession || "Other field work"}
            />
            <div>
              <strong>{name.trim() || "My workspace"}</strong>
              <span>{profile.profession}</span>
              <small>With {profile.character}</small>
            </div>
          </div>
          <nav aria-label="Account">
            <a
              href="/app/profile"
              aria-current={!settings ? "page" : undefined}
              onClick={(e) => {
                if (!settings) e.preventDefault();
              }}
            >
              <UserRound />
              Profile
            </a>
            <a
              href="/app/settings"
              aria-current={settings ? "page" : undefined}
              onClick={(e) => {
                if (
                  settings ||
                  (dirty &&
                    !confirm("Leave without saving your profile changes?"))
                )
                  e.preventDefault();
              }}
            >
              <SlidersHorizontal />
              Settings
            </a>
          </nav>
          <form
            action="/api/logout"
            method="post"
            onSubmit={(e) => {
              if (
                dirty &&
                !confirm("Log out without saving your profile changes?")
              )
                e.preventDefault();
            }}
          >
            <button>
              <LogOut />
              Log out
            </button>
          </form>
        </aside>
        <main className="ka-content">{children}</main>
      </div>
    </div>
  );
}

export function AccessPortrait() {
  const [name, setName] = useState<"Mira" | "Arin">("Mira");
  return (
    <aside className="ka-showcase">
      <SpaceAvatar
        companion={name}
        change={setName}
        profession={name === "Mira" ? "Doctor" : "Electrician"}
      />
      <div>
        <h2>Meet {name}.</h2>
        <p>Talk through a task, add a photo and review your report together.</p>
      </div>
    </aside>
  );
}

export function PasswordField({ signup }: { signup: boolean }) {
  const [visible, show] = useState(false);
  return (
    <div className="ka-pass">
      <label htmlFor="account-password">
        Password {signup && <small>10+ characters</small>}
      </label>
      <div>
        <input
          id="account-password"
          type={visible ? "text" : "password"}
          name="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
          minLength={signup ? 10 : 1}
          maxLength={256}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}
