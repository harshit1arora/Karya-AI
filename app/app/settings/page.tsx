"use client";

import {WorkProfile} from "@/components/shell/AppShell";
import {useContext, useState } from "react";
import {
  Accessibility,
  Check,
  Cloud,
  Database,
  Languages,
  Moon,
  RefreshCw,
  Server,
  Sun,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, CardHeader, KeyValue, Switch } from "@/components/ui";
import { LANGS } from "@/lib/i18n";
import { clearAll } from "@/lib/idb";
import { useAppStore } from "@/store/useAppStore";
import { BUILD_STAMP } from "@/lib/utils";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  const profile=useContext(WorkProfile);
  const maintenance=profile?.profession==="Maintenance technician";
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
    <div className="space-y-3">
      <div>
        <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Settings</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          Language, accessibility, connectivity and data controls for this device.
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Language" subtitle="Changing language never loses task progress" icon={<Languages size={13} />} />
          <div className="grid grid-cols-2 gap-1.5 p-3">
            {LANGS.map((l) => (
              <button
                key={l.code}
                disabled={!l.configured}
                onClick={() => setLang(l.code)}
                className={cn(
                  "flex items-center justify-between rounded-lg border px-2 py-1.5 text-left",
                  voice.lang === l.code ? "border-primary bg-primary-soft" : "border-line bg-surface",
                  !l.configured && "cursor-not-allowed opacity-50",
                )}
              >
                <div>
                  <div className="text-[13.5px] font-medium text-fg">{l.native}</div>
                  <div className="text-[10.5px] text-faint">{l.code}</div>
                </div>
                {voice.lang === l.code ? <Check size={13} className="text-primary" /> : null}
                {!l.configured ? <Badge tone="neutral">n/a</Badge> : null}
              </button>
            ))}
          </div>
          <div className="border-t border-line px-3 py-2 text-[11px] leading-relaxed text-faint">
            Languages marked n/a are not configured in this build. The app does not pretend to understand a
            language it has no model for.
          </div>
        </Card>

        <Card>
          <CardHeader title="Accessibility" subtitle="For a noisy site, one hand and bright sunlight" icon={<Accessibility size={13} />} />
          <div className="space-y-1 p-3">
            {[
              { k: "voiceFirst" as const, t: "Voice-first mode" },
              { k: "spokenInstructions" as const, t: "Read checklist steps aloud" },
              { k: "largeText" as const, t: "Large text" },
              { k: "highContrast" as const, t: "High contrast" },
              { k: "reducedMotion" as const, t: "Reduced motion" },
              { k: "lowBandwidth" as const, t: "Low-bandwidth mode" },
            ].map((row) => (
              <div key={row.k} className="flex items-center justify-between rounded-lg border border-line px-2.5 py-1.5">
                <span className="text-[12.5px] text-fg">{row.t}</span>
                <Switch checked={voice[row.k]} onChange={(v) => setVoice({ [row.k]: v })} label={row.t} />
              </div>
            ))}
            <div className="flex items-center justify-between rounded-lg border border-line px-2.5 py-1.5">
              <span className="text-[12.5px] text-fg">Theme</span>
              <div className="flex gap-1">
                <Button size="sm" variant={theme === "light" ? "primary" : "ghost"} onClick={() => setTheme("light")}>
                  <Sun size={11} /> Light
                </Button>
                <Button size="sm" variant={theme === "dark" ? "primary" : "ghost"} onClick={() => setTheme("dark")}>
                  <Moon size={11} /> Dark
                </Button>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Connectivity and services" icon={<Server size={13} />} />
          <div className="space-y-1 p-3">
            <div className="flex items-center justify-between rounded-lg border border-line px-2.5 py-1.5">
              <div>
                <div className="text-[12.5px] text-fg">Simulate offline</div>
                <div className="text-[10.5px] text-faint">Use local drafts. Submit manually when connected.</div>
              </div>
              <Switch checked={!online} onChange={(v) => setOnline(!v)} label="Simulate offline" />
            </div>
            <div className="rounded-lg border border-line p-2.5">
              <div className="mb-1 flex items-center gap-1.5">
                <Cloud size={11} className={liveApi ? "text-success" : "text-faint"} />
                <span className="text-[12px] font-semibold text-fg">Sarvam AI</span>
                <Badge tone={liveApi ? "success" : "warning"} dot>
                  {liveApi ? "key configured server-side" : "demo pipeline"}
                </Badge>
              </div>
              <KeyValue k="Speech-to-text" v="saaras:v4" mono />
              <KeyValue k="Text-to-speech" v="bulbul:v3" mono />
              <KeyValue k="Extraction" v="deterministic rule engine" />
              <KeyValue k="Credentials" v="server-side only (.env.local)" />
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">
                If voice is unavailable, type your observation. No sample answer is substituted.
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Data on this device" icon={<Database size={13} />} />
          <div className="space-y-1.5 p-3">
            {maintenance&&<><KeyValue k="Tasks in workspace" v={String(tasks.length)} />
            <KeyValue k="Evidence items" v={String(evidenceCount)} /></>}
            <KeyValue k="Draft storage" v="IndexedDB + localStorage" />
            <KeyValue k="Build" v={BUILD_STAMP} mono />
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  if(!window.confirm("Remove drafts and attachments from this browser? Unsynced work will be lost. Shared reports will stay on the server."))return;
                  await clearAll();
                  await useAppStore.persist.clearStorage();
                  window.location.reload();
                }}
              >
                <Trash2 size={11} /> Clear offline cache
              </Button>
              {maintenance&&<Button
                size="sm"
                variant={confirmReset ? "danger" : "secondary"}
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
                <RefreshCw size={11} /> {confirmReset ? "Confirm reset" : "Reset demo data"}
              </Button>}
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
              These are practice tasks. Drafts stay in this browser. Submitting shares the report and attached files with authorized reviewers. Live voice uses Sarvam. Keep personal and patient information out of practice evidence.
            </p>
          </div>
        </Card>
      </div>

      <Card className="flex flex-wrap items-center gap-2 px-3 py-2">
        <Badge tone="saffron">Authority boundary</Badge>
        <span className="text-[11.5px] text-muted">
          This application documents observations and prepares evidence for review. It does not certify
          feasibility, structural, electrical or fire safety, or give legal, financial or medical advice.
        </span>
      </Card>
    </div>
  );
}
