"use client";

import { useRef, useState } from "react";
import { Camera, FileText, Gauge, ImagePlus, ScanLine, Upload } from "lucide-react";
import { Badge, Button, Dialog, Select } from "@/components/ui";
import { QualityBadge } from "@/components/common";
import { renderSyntheticPhoto, type Defect, type PhotoKind } from "@/lib/demo-images";
import { analyzeFile } from "@/lib/image-quality";
import type { Evidence, QualityMetrics } from "@/lib/types";
import { nowISO, uid } from "@/lib/utils";
import { cn } from "@/lib/utils";

const KINDS: Array<{ id: PhotoKind; label: string; icon: React.ElementType; note: string }> = [
  { id: "wide", label: "Equipment wide shot", icon: Camera, note: "pump + motor on the plinth" },
  { id: "nameplate", label: "Nameplate", icon: ScanLine, note: "model / serial numbers" },
  { id: "gauge", label: "Gauge / display", icon: Gauge, note: "temperature dial" },
  { id: "leak", label: "Leak area", icon: ImagePlus, note: "oil pool under the gland" },
  { id: "doc", label: "Service log page", icon: FileText, note: "printed document" },
];

const DEFECTS: Array<{ id: Defect; label: string }> = [
  { id: "none", label: "Clean capture" },
  { id: "blur", label: "Blurred (motion / focus)" },
  { id: "dark", label: "Too dark (low light)" },
  { id: "glare", label: "Glare (direct sun)" },
];

export function CaptureDialog({
  open,
  onClose,
  onCapture,
  stepId,
}: {
  open: boolean;
  onClose: () => void;
  onCapture: (ev: Evidence) => void;
  stepId: string;
}) {
  const [mode, setMode] = useState<"simulate" | "real">("simulate");
  const [kind, setKind] = useState<PhotoKind>(stepId==="S2"?"wide":stepId==="S3"?"leak":stepId==="S5"?"doc":"gauge");
  const [defect, setDefect] = useState<Defect>("none");
  const [reading, setReading] = useState(78);
  const [preview, setPreview] = useState<{ dataUrl: string; metrics: QualityMetrics } | null>(null);
  const [pending, setPending] = useState<{ dataUrl: string; metrics: QualityMetrics; source: "simulated" | "real" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function build() {
    setErr("");
    setBusy(true);
    try {
      const shot = renderSyntheticPhoto(kind, defect, reading);
      if (!shot.dataUrl) {
        setErr("Canvas is unavailable in this browser, so a synthetic photo cannot be drawn.");
        setBusy(false);
        return;
      }
      setPreview({ dataUrl: shot.dataUrl, metrics: shot.metrics });
      setPending({ ...shot, source: "simulated" });
    } finally {
      setBusy(false);
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    setErr("");
    setBusy(true);
    try {
      const res = await analyzeFile(f);
      setPreview(res);
      setPending({ ...res, source: "real" });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not read that image.");
    } finally {
      setBusy(false);
    }
  }

  function attach() {
    if (!pending) return;
    const meta = KINDS.find((k) => k.id === kind);
    const ev: Evidence = {
      id: uid("E"),
      type: kind === "doc" ? "document" : "photo",
      label: meta?.label ?? "Photograph",
      stepId,
      capturedAt: nowISO(),
      dataUrl: pending.dataUrl,
      quality: pending.metrics.verdict,
      qualityMetrics: pending.metrics,
      service: "vision-ocr",
      version: 1,
      simulated: pending.source === "simulated",
      synth: pending.source === "simulated" ? { kind, defect, reading } : undefined,
      notes: pending.source === "simulated" && kind === "leak" ? "leak-visible" : undefined,
    };
    onCapture(ev);
    setPreview(null);
    setPending(null);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Capture evidence"
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={attach} disabled={!pending || busy}>
            Attach evidence
          </Button>
        </>
      }
    >
      <div className="grid gap-3 md:grid-cols-[1fr_1fr]">
        <div>
          <div className="mb-2 inline-flex rounded-lg border border-line bg-bg p-0.5">
            {[
              { id: "simulate" as const, label: "Simulate field photo" },
              { id: "real" as const, label: "Camera / upload" },
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id);
                  setPreview(null);
                  setPending(null);
                }}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[12.5px] font-medium",
                  mode === m.id ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {mode === "real" && <label>What are you capturing? <select value={kind} onChange={e=>setKind(e.target.value as PhotoKind)}>{KINDS.map(k=><option key={k.id} value={k.id}>{k.label}</option>)}</select></label>}
          {mode === "simulate" ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {KINDS.map((k) => {
                  const Icon = k.icon;
                  return (
                    <button
                      key={k.id}
                      onClick={() => setKind(k.id)}
                      className={cn(
                        "rounded-lg border px-2 py-1.5 text-left transition-colors",
                        kind === k.id ? "border-primary bg-primary-soft" : "border-line bg-surface hover:border-line-strong",
                      )}
                    >
                      <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg">
                        <Icon size={11} /> {k.label}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-faint">{k.note}</div>
                    </button>
                  );
                })}
              </div>

              <label className="block">
                <span className="text-[11.5px] font-medium text-muted">Condition to simulate</span>
                <Select
                  value={defect}
                  onChange={(e) => setDefect(e.target.value as Defect)}
                  className="mt-1 w-full"
                >
                  {DEFECTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </label>

              {kind === "gauge" ? (
                <label className="block">
                  <span className="text-[11.5px] font-medium text-muted">Dial reading to draw (°C)</span>
                  <input
                    type="number"
                    value={reading}
                    onChange={(e) => setReading(Number(e.target.value))}
                    className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-3 text-[13px] text-fg"
                  />
                </label>
              ) : null}

              <Button variant="secondary" size="sm" className="w-full" onClick={build} disabled={busy}>
                <Camera size={13} /> Render and measure
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-line-strong px-3 py-6 text-center hover:border-primary/50"
              >
                <Upload size={18} className="text-muted" />
                <span className="text-[13px] font-medium text-fg">Take a photo or upload one</span>
                <span className="text-[11.5px] text-faint">
                  Runs the real blur / lighting analyser on your image
                </span>
              </button>
            </div>
          )}

          {err ? (
            <div className="mt-2 rounded-lg bg-critical-soft px-2 py-1.5 text-[12px] text-critical">{err}</div>
          ) : null}
        </div>

        <div className="rounded-xl border border-line bg-bg p-2">
          {preview ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview.dataUrl}
                alt="Evidence preview"
                className="w-full rounded-lg border border-line object-cover"
              />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[11.5px] font-semibold uppercase tracking-wide text-faint">
                  Quality analysis
                </span>
                <QualityBadge quality={preview.metrics.verdict} />
              </div>
              <div className="mt-1.5 space-y-1">
                {[
                  ["Sharpness (Laplacian variance)", preview.metrics.sharpness, preview.metrics.sharpness < 14 ? "bad" : "ok"],
                  ["Mean luminance", preview.metrics.luminance, preview.metrics.luminance < 52 ? "bad" : "ok"],
                  ["Contrast (σ)", preview.metrics.contrast, preview.metrics.contrast < 16 ? "bad" : "ok"],
                ].map(([label, value, status]) => (
                  <div key={String(label)} className="flex items-center justify-between text-[11.5px]">
                    <span className="text-muted">{label}</span>
                    <span className={cn("font-mono", status === "bad" ? "text-critical" : "text-success")}>
                      {String(value)}
                    </span>
                  </div>
                ))}
              </div>
              <p
                className={cn(
                  "mt-2 rounded-lg px-2 py-1.5 text-[11.5px] leading-snug",
                  preview.metrics.verdict === "good"
                    ? "bg-success-soft text-success"
                    : "bg-critical-soft text-critical",
                )}
              >
                {preview.metrics.reason}
              </p>
              {preview.metrics.verdict !== "good" ? (
                <p className="mt-1 text-[11px] leading-snug text-muted">
                  You can still attach it — it will be recorded as unusable and the reading stays null. The
                  copilot will not read a value out of it.
                </p>
              ) : null}
            </>
          ) : (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-1 text-center">
              <ScanLine size={20} className="text-faint" />
              <div className="text-[12.5px] font-medium text-fg">No capture yet</div>
              <div className="max-w-[200px] text-[11.5px] leading-snug text-faint">
                Render a simulated photo or upload your own — the quality metrics are measured, not faked.
              </div>
              <Badge tone="neutral" className="mt-1">
                evidence → step {stepId}
              </Badge>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
