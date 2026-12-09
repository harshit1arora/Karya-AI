"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Eye,
  HelpCircle,
  Loader2,
  MinusCircle,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui";
import type { FieldState, QualityStatus, StepStatus, WorkflowState } from "@/lib/types";
import { cn } from "@/lib/utils";

export function FieldStateBadge({ state }: { state: FieldState }) {
  const map: Record<FieldState, { tone: "neutral" | "success" | "warning" | "critical" | "primary" | "violet"; label: string }> = {
    confirmed: { tone: "success", label: "confirmed" },
    "ai-extracted": { tone: "primary", label: "AI extracted" },
    unverified: { tone: "neutral", label: "unverified" },
    missing: { tone: "warning", label: "missing" },
    unreadable: { tone: "critical", label: "unreadable" },
    contradictory: { tone: "critical", label: "contradictory" },
    "not-applicable": { tone: "neutral", label: "n/a" },
  };
  const v = map[state];
  return <Badge tone={v.tone}>{v.label}</Badge>;
}

export function QualityBadge({ quality, compact }: { quality: QualityStatus; compact?: boolean }) {
  if (quality === "good") return <Badge tone="success">legible</Badge>;
  if (quality === "blurred") return <Badge tone="critical">blurred</Badge>;
  if (quality === "dark") return <Badge tone="critical">too dark</Badge>;
  if (quality === "glare") return <Badge tone="critical">glare</Badge>;
  if (quality === "unreadable") return <Badge tone="critical">unreadable</Badge>;
  return <Badge tone="neutral">{compact ? "—" : "unchecked"}</Badge>;
}

export function StepStatusIcon({ status }: { status: StepStatus }) {
  const base = "grid h-5 w-5 place-items-center rounded-full shrink-0";
  switch (status) {
    case "completed":
      return (
        <span className={cn(base, "bg-success text-white")}>
          <CheckCircle2 size={12} />
        </span>
      );
    case "in-progress":
      return (
        <span className={cn(base, "border-2 border-primary text-primary")}>
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
        </span>
      );
    case "evidence-required":
      return (
        <span className={cn(base, "bg-warning-soft text-warning")}>
          <AlertTriangle size={11} />
        </span>
      );
    case "needs-confirmation":
      return (
        <span className={cn(base, "bg-primary-soft text-primary")}>
          <HelpCircle size={11} />
        </span>
      );
    case "validation-failed":
      return (
        <span className={cn(base, "bg-critical-soft text-critical")}>
          <XCircle size={11} />
        </span>
      );
    case "escalated":
      return (
        <span className={cn(base, "bg-saffron-soft text-[#9a3412] dark:text-saffron")}>
          <ShieldAlert size={11} />
        </span>
      );
    default:
      return (
        <span className={cn(base, "border border-line-strong text-faint")}>
          <CircleDashed size={11} />
        </span>
      );
  }
}

export function WorkflowChip({ state }: { state: WorkflowState }) {
  const tone: Record<WorkflowState, "neutral" | "primary" | "success" | "warning" | "critical" | "saffron"> = {
    Assigned: "neutral",
    "In Progress": "primary",
    "Evidence Collection": "primary",
    Validation: "violet" as never,
    Resolution: "warning",
    "Dossier Preparation": "primary",
    "Expert Review": "saffron",
    Reviewed: "success",
  };
  return (
    <Badge tone={tone[state] ?? "neutral"} dot>
      {state}
    </Badge>
  );
}

export function ConfidenceMeter({ value, size = "sm" }: { value: number | null; size?: "sm" | "md" }) {
  if (value === null) {
    return <span className="text-[11.5px] italic text-faint">confidence unavailable</span>;
  }
  const pctv = Math.round(value * 100);
  const tone = pctv >= 90 ? "bg-success" : pctv >= 70 ? "bg-warning" : "bg-critical";
  const text = pctv >= 90 ? "text-success" : pctv >= 70 ? "text-warning" : "text-critical";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("overflow-hidden rounded-full bg-line", size === "sm" ? "h-1 w-10" : "h-1.5 w-16")}>
        <span className={cn("block h-full rounded-full", tone)} style={{ width: `${pctv}%` }} />
      </span>
      <span className={cn("font-mono", text, size === "sm" ? "text-[11px]" : "text-[12.5px]")}>{pctv}%</span>
    </span>
  );
}

export function SyntheticChip() {
  return (
    <Badge tone="saffron" title="Synthetic demo data — not a real inspection record">
      synthetic data
    </Badge>
  );
}

export function RuleResultBadge({ result }: { result: "pass" | "fail" | "warn" | "not-applicable" }) {
  if (result === "pass") return <Badge tone="success">pass</Badge>;
  if (result === "fail") return <Badge tone="critical">fail</Badge>;
  if (result === "warn") return <Badge tone="warning">warn</Badge>;
  return (
    <Badge tone="neutral">
      <MinusCircle size={9} /> n/a
    </Badge>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px] text-muted">
      <Loader2 size={13} className="animate-spin" /> {label}
    </div>
  );
}

export function EvidenceThumb({
  dataUrl,
  quality,
  size = 44,
}: {
  dataUrl?: string;
  quality?: QualityStatus;
  size?: number;
}) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-md border border-line bg-bg"
      style={{ width: size, height: size }}
    >
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={dataUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center text-faint">
          <Eye size={size > 40 ? 14 : 11} />
        </div>
      )}
      {quality && quality !== "good" && quality !== "unchecked" ? (
        <span className="absolute inset-x-0 bottom-0 bg-critical/85 text-center text-[8px] font-semibold uppercase tracking-wide text-white">
          {quality}
        </span>
      ) : null}
    </div>
  );
}
