"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  AudioLines,
  CheckCircle2,
  Camera,
  FileText,
  History,
  Layers,
  RefreshCw,
  ScanLine,
  StickyNote,
} from "lucide-react";
import { Badge, Button, Card, Dialog, EmptyState, Metric, Progress, Select, Tabs } from "@/components/ui";
import { ConfidenceMeter, EvidenceThumb, QualityBadge, SyntheticChip } from "@/components/common";
import { useAppStore } from "@/store/useAppStore";
import { THRESHOLDS } from "@/lib/image-quality";
import { fmtDateTime } from "@/lib/utils";
import type { Defect } from "@/lib/demo-images";
import type { Evidence } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPE_ICON = {
  photo: Camera,
  audio: AudioLines,
  document: FileText,
  form: ScanLine,
  note: StickyNote,
} as const;

export default function EvidencePage() {
  const tasks = useAppStore((s) => s.tasks);
  const activeTaskId = useAppStore((s) => s.activeTaskId);
  const retakeEvidence = useAppStore((s) => s.retakeEvidence);
  const notify = useAppStore((s) => s.notify);
  const task = tasks.find((t) => t.id === activeTaskId) ?? tasks[0];

  const [tab, setTab] = useState("all");
  const [quality, setQuality] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [showSuperseded, setShowSuperseded] = useState(false);

  const evidence = useMemo(() => {
    if (!task) return [];
    return task.evidence
      .filter((e) => (showSuperseded ? true : !e.supersededBy))
      .filter((e) => tab === "all" || e.type === tab)
      .filter((e) => quality === "all" || e.quality === quality)
      .slice()
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  }, [task, tab, quality, showSuperseded]);

  const open = task?.evidence.find((e) => e.id === openId) ?? null;

  const counts = useMemo(() => {
    if (!task) return { total: 0, good: 0, bad: 0, photos: 0 };
    const live = task.evidence.filter((e) => !e.supersededBy);
    return {
      total: live.length,
      good: live.filter((e) => e.quality === "good").length,
      bad: live.filter((e) => e.quality !== "good" && e.quality !== "unchecked").length,
      photos: live.filter((e) => e.type === "photo").length,
    };
  }, [task]);

  if (!task) return <div className="py-16 text-center text-[13.5px] text-muted">Loading…</div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">Evidence vault</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {task.code} · every material fact links back to one of these items. Originals are never
            overwritten.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SyntheticChip />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setShowSuperseded((v) => !v)}
            aria-pressed={showSuperseded}
          >
            <History size={12} /> {showSuperseded ? "Hide" : "Show"} superseded
          </Button>
        </div>
      </div>

      <Card className="grid grid-cols-2 divide-line overflow-hidden sm:grid-cols-4 sm:divide-x">
        <Metric
          label="Live items"
          value={counts.total}
          hint="current versions only"
          icon={<Layers size={13} />}
          tone="primary"
        />
        <Metric
          label="Legible"
          value={counts.good}
          hint="passed the quality gate"
          icon={<CheckCircle2 size={13} />}
          tone="success"
        />
        <Metric
          label="Unusable"
          value={counts.bad}
          hint={counts.bad ? "reading stays null" : "none flagged"}
          icon={<AlertTriangle size={13} />}
          tone={counts.bad ? "critical" : "neutral"}
        />
        <Metric
          label="Photographs"
          value={counts.photos}
          hint="camera captures"
          icon={<Camera size={13} />}
        />
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "all", label: "All" },
            { id: "photo", label: "Photos" },
            { id: "audio", label: "Audio" },
            { id: "document", label: "Documents" },
            { id: "form", label: "Forms" },
          ]}
        />
        <Select value={quality} onChange={(e) => setQuality(e.target.value)} aria-label="Filter by quality">
          <option value="all">Any quality</option>
          <option value="good">Legible only</option>
          <option value="blurred">Blurred</option>
          <option value="dark">Too dark</option>
          <option value="glare">Glare</option>
          <option value="unreadable">Unreadable</option>
        </Select>
      </div>

      {!evidence.length ? (
        <Card className="p-6">
          <EmptyState title="No evidence in this filter" body="Capture evidence from the copilot workspace." />
        </Card>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {evidence.map((e) => {
          const Icon = TYPE_ICON[e.type];
          return (
            <Card
              key={e.id}
              interactive
              className={cn("group overflow-hidden", e.supersededBy && "opacity-55")}
              onClick={() => setOpenId(e.id)}
            >
              <div className="relative">
                {e.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={e.dataUrl}
                    alt={e.label}
                    className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 bg-bg text-faint">
                    <Icon size={20} />
                    <span className="text-[10px] uppercase tracking-wide">{e.type}</span>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1120]/45 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                <div className="absolute left-1.5 top-1.5 flex gap-1">
                  <Badge tone="neutral" className="border-transparent bg-surface/85 backdrop-blur">
                    <Icon size={9} /> {e.type}
                  </Badge>
                </div>
                <div className="absolute right-1.5 top-1.5">
                  <QualityBadge quality={e.quality} />
                </div>
                {e.supersededBy ? (
                  <div className="absolute inset-x-0 bottom-0 bg-[#0b1120]/70 py-0.5 text-center text-[10px] font-medium text-white">
                    superseded by {e.supersededBy}
                  </div>
                ) : null}
              </div>
              <div className="px-2.5 py-2">
                <div className="truncate text-[12.5px] font-medium text-fg">{e.label}</div>
                <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-faint">
                  <span className="font-mono">{e.id}</span>
                  <span className="rounded bg-bg px-1 font-mono">{e.stepId}</span>
                </div>
                {e.extracted?.length ? (
                  <div className="mt-1 flex flex-wrap gap-0.5">
                    {e.extracted.slice(0, 2).map((x, i) => (
                      <span key={i} className="rounded bg-primary-soft px-1 py-[1px] text-[10px] font-medium text-primary">
                        {x.fieldId}={String(x.value)}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      {/* viewer */}
      <Dialog
        open={!!open}
        onClose={() => setOpenId(null)}
        title={open ? `${open.id} · ${open.label}` : ""}
        wide
        footer={
          open ? (
            <>
              {open.supersededBy ? (
                <Badge tone="neutral">superseded by {open.supersededBy}</Badge>
              ) : null}
              {open.synth && !open.supersededBy ? (
                <RetakeControls
                  onRetake={(d) => {
                    retakeEvidence(task.id, open.id, d);
                    notify(`${open.id} superseded — original preserved`, "ok");
                    setOpenId(null);
                  }}
                />
              ) : null}
              <Button variant="ghost" onClick={() => setOpenId(null)}>
                Close
              </Button>
            </>
          ) : null
        }
      >
        {open ? (
          <div className="grid gap-3 md:grid-cols-[1.1fr_1fr]">
            <div>
              {open.dataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={open.dataUrl}
                  alt={open.label}
                  className="w-full rounded-lg border border-line object-contain"
                />
              ) : (
                <div className="rounded-lg border border-line bg-bg p-3">
                  <div className="mb-1 text-[11px] uppercase tracking-wide text-faint">Transcript</div>
                  <div className="text-[13.5px] leading-relaxed text-fg">{open.transcript}</div>
                  <div className="mt-2 text-[11px] text-faint">
                    Synthetic demo note — no audio blob is stored, so playback is disabled rather than faked.
                  </div>
                </div>
              )}
              {open.transcript && open.dataUrl ? (
                <div className="mt-2 rounded-lg border border-line bg-bg p-2 text-[12.5px] leading-relaxed text-fg">
                  “{open.transcript}”
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <div className="rounded-lg border border-line p-2.5">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
                  Source metadata
                </div>
                {[
                  ["Evidence ID", open.id],
                  ["Type", open.type],
                  ["Checklist step", open.stepId],
                  ["Captured", fmtDateTime(open.capturedAt)],
                  ["Service", open.service],
                  ["Version", `v${open.version}`],
                  ["Synthetic", open.simulated ? "yes (demo data)" : "no"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between border-b border-line/60 py-1 last:border-0">
                    <span className="text-[11.5px] text-muted">{k}</span>
                    <span className="font-mono text-[11.5px] text-fg">{String(v)}</span>
                  </div>
                ))}
              </div>

              {open.qualityMetrics ? (
                <div className="rounded-lg border border-line p-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">
                      Measured quality
                    </span>
                    <QualityBadge quality={open.quality} />
                  </div>
                  {[
                    ["Sharpness", open.qualityMetrics.sharpness, THRESHOLDS.blurVariance, true],
                    ["Luminance", open.qualityMetrics.luminance, THRESHOLDS.darkLuminance, true],
                    ["Contrast σ", open.qualityMetrics.contrast, THRESHOLDS.lowContrast, true],
                  ].map(([label, value, threshold]) => (
                    <div key={String(label)} className="mb-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted">{label}</span>
                        <span className="font-mono text-fg">
                          {String(value)} <span className="text-faint">/ min {String(threshold)}</span>
                        </span>
                      </div>
                      <Progress
                        value={Math.min(100, (Number(value) / (Number(threshold) * 3)) * 100)}
                        height={3}
                        tone={Number(value) < Number(threshold) ? "critical" : "success"}
                      />
                    </div>
                  ))}
                  <p className="mt-1 text-[11px] leading-snug text-muted">{open.qualityMetrics.reason}</p>
                </div>
              ) : null}

              {open.extracted?.length ? (
                <div className="rounded-lg border border-line p-2.5">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
                    Fields read from this item
                  </div>
                  {open.extracted.map((x, i) => (
                    <div key={i} className="flex items-center justify-between border-b border-line/60 py-1 last:border-0">
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-fg">{x.fieldId}</div>
                        <div className="truncate text-[10px] text-faint">{x.rule}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11.5px] font-semibold text-fg">
                          {String(x.value)} {x.unit ?? ""}
                        </span>
                        <ConfidenceMeter value={x.confidence} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>

      <Card className="flex items-start gap-2 px-3 py-2">
        <AlertTriangle size={12} className="mt-0.5 shrink-0 text-warning" />
        <p className="text-[11.5px] leading-relaxed text-muted">
          Quality thresholds in this build: Laplacian variance ≥ {THRESHOLDS.blurVariance}, mean luminance{" "}
          {THRESHOLDS.darkLuminance}–{THRESHOLDS.glareLuminance}, contrast σ ≥ {THRESHOLDS.lowContrast}. They
          are measured on every capture — including your own uploads — and are deliberately conservative.
        </p>
      </Card>
    </div>
  );
}

function RetakeControls({ onRetake }: { onRetake: (d: Defect) => void }) {
  const [defect, setDefect] = useState<Defect>("none");
  return (
    <div className="mr-auto flex items-center gap-1.5">
      <Layers size={11} className="text-faint" />
      <Select
        value={defect}
        onChange={(e) => setDefect(e.target.value as Defect)}
        aria-label="Retake condition"
        className="h-8 text-[12px]"
      >
        <option value="none">Clean capture</option>
        <option value="blur">Still blurred</option>
        <option value="dark">Still dark</option>
        <option value="glare">With glare</option>
      </Select>
      <Button size="sm" variant="primary" onClick={() => onRetake(defect)}>
        <RefreshCw size={11} /> Retake
      </Button>
    </div>
  );
}
