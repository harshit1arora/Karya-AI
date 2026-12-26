"use client";
import { WorkProfile } from "@/components/WorkerGuide";
import { AccountFrame } from "@/components/Account";
import { useContext, useState, useEffect } from "react";
import {
  Moon,
  Sun,
  Check,
  ChevronRight,
  Server,
  Database,
  ShieldCheck,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { LANGS } from "@/lib/i18n";
import { clearAll } from "@/lib/idb";
import { useAppStore } from "@/store/useAppStore";
import { BUILD_STAMP } from "@/lib/utils";

function Toggle({
  label,
  on,
  change,
}: {
  label: string;
  on: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="ka-toggle"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => change(!on)}
    >
      <span>{label}</span>
      <i>{on && <Check size={13} />}</i>
    </button>
  );
}
export default function SettingsPage() {
  const profile = useContext(WorkProfile);
  // Wait for device preferences before allowing edits to the server defaults.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const maintenance = profile?.profession === "Maintenance technician";
  const voice = useAppStore((s) => s.voice);
  const setVoice = useAppStore((s) => s.setVoice);
  const setLang = useAppStore((s) => s.setLang);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const online = useAppStore((s) => s.online);
  const setOnline = useAppStore((s) => s.setOnline);
  const liveApi = useAppStore((s) => s.liveApi);
  const resetDemo = useAppStore((s) => s.resetDemo);
  const notify = useAppStore((s) => s.notify);
  const tasks = useAppStore((s) => s.tasks);
  const [confirmReset, setConfirmReset] = useState(false);

  const evidenceCount = tasks.reduce((a, t) => a + t.evidence.length, 0);

  return (
    <AccountFrame
      settings
      profile={profile ?? {}}
      name={profile?.displayName || "My workspace"}
    >
      <div className="ka-title">
        <h1>Settings</h1>
        <p>These preferences apply to this device.</p>
      </div>
      <fieldset className="ka-controls" disabled={!ready}>
        <section className="ka-pref">
          <div className="ka-pair">
            <h2>Appearance</h2>
            <div className="ka-theme">
              {(["light", "dark"] as const).map((mode) => (
                <button
                  key={mode}
                  aria-pressed={mode === theme}
                  onClick={() => setTheme(mode)}
                >
                  {mode === "light" ? (
                    <>
                      <Sun />
                      Light
                    </>
                  ) : (
                    <>
                      <Moon />
                      Dark
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
          <label className="ka-pair">
            <span>Checklist language</span>
            <select
              value={voice.lang}
              onChange={(e) => {
                const lang = LANGS.find((l) => l.code === e.target.value);
                if (lang?.configured) setLang(lang.code);
              }}
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code} disabled={!l.configured}>
                  {l.native}
                  {l.native !== l.label ? " · " + l.label : ""}
                  {!l.configured ? " (unavailable)" : ""}
                </option>
              ))}
            </select>
          </label>
        </section>
        <section className="ka-pref">
          <h2>Voice & accessibility</h2>
          {(
            [
              ["voiceFirst", "Voice-first mode"],
              ["spokenInstructions", "Read checklist steps aloud"],
              ["largeText", "Large text"],
              ["highContrast", "High contrast"],
              ["reducedMotion", "Reduced motion"],
              ["lowBandwidth", "Low-bandwidth mode"],
            ] as const
          ).map(([key, label]) => (
            <Toggle
              key={key}
              label={label}
              on={voice[key]}
              change={(v) => setVoice({ [key]: v })}
            />
          ))}
        </section>
        {!process.env.NEXT_PUBLIC_BACKEND_URL && (
          <>
            <details className="ka-pref">
              <summary>
                <Server />
                Connectivity & services
                <ChevronRight />
              </summary>
              <Toggle
                label="Simulate offline"
                on={!online}
                change={(v) => setOnline(!v)}
              />
              <p>
                Use local drafts and submit manually when connected. You can
                type if voice is unavailable.
              </p>
              <dl>
                {[
                  [
                    "Sarvam AI",
                    liveApi ? "Key configured on server" : "Demo pipeline",
                  ],
                  ["Speech to text", "saaras:v4"],
                  ["Text to speech", "bulbul:v3"],
                  ["Extraction", "Deterministic rules"],
                  ["Credentials", "Server-side only"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </details>
            <details className="ka-pref">
              <summary>
                <Database />
                Data on this device
                <ChevronRight />
              </summary>
              <dl>
                {maintenance && (
                  <>
                    <div>
                      <dt>Tasks in workspace</dt>
                      <dd>{tasks.length}</dd>
                    </div>
                    <div>
                      <dt>Evidence items</dt>
                      <dd>{evidenceCount}</dd>
                    </div>
                  </>
                )}
                <div>
                  <dt>Draft storage</dt>
                  <dd>IndexedDB + localStorage</dd>
                </div>
                <div>
                  <dt>Build</dt>
                  <dd>{BUILD_STAMP}</dd>
                </div>
              </dl>
              <p>
                Drafts stay in this browser. Submission shares the report and
                attachments with authorized reviewers. Live voice uses Sarvam.
                Keep personal and patient information out of practice evidence.
              </p>
              <div className="ka-data">
                {" "}
                <button
                  type="button"

                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Remove drafts and attachments from this browser? Unsynced work will be lost. Shared reports will stay on the server.",
                      )
                    )
                      return;
                    await clearAll();
                    await useAppStore.persist.clearStorage();
                    window.location.reload();
                  }}
                >
                  <Trash2 size={11} /> Clear offline cache
                </button>
                {maintenance && (
                  <button
                    type="button"
                    data-confirm={confirmReset}
                    onClick={() => {
                      if (!confirmReset) {
                        setConfirmReset(true);
                        notify("Press again to reset the demo data", "warn");
                        setTimeout(() => setConfirmReset(false), 4000);
                        return;
                      }
                      resetDemo();
                      setConfirmReset(false);
                      notify("Demo data regenerated", "ok");
                    }}
                  >
                    <RefreshCw size={11} />{" "}
                    {confirmReset ? "Confirm reset" : "Reset demo data"}
                  </button>
                )}
              </div>
            </details>
          </>
        )}
      </fieldset>
      <p className="ka-boundary">
        <ShieldCheck />
        Kaarya records observations for expert review. It cannot certify safety
        or feasibility or give medical, legal or financial advice.
      </p>
    </AccountFrame>
  );
}
