"use client";
import { useRef, type ReactNode } from "react";
import {
  Camera,
  FileText,
  AudioLines,
  StickyNote,
  X,
  ChevronRight,
  Pencil,
  Paperclip,
  ClipboardList,
  AlertCircle,
} from "lucide-react";
import { getPack } from "@/lib/taskpack";
import { organizerPack, slots } from "@/lib/organizer";
import type { Task, Evidence } from "@/lib/types";
import { PhotoProof } from "./PhotoProof";
import "./report-book.css";

export function ReportBanner({
  label,
  title,
  count,
  total,
  files,
}: {
  label: string;
  title: string;
  count: number;
  total: number;
  files: number;
}) {
  return (
    <div className="rb-banner">
      <small>
        <ClipboardList size={16} />
        {label}
      </small>
      <h2>{title}</h2>
      <div>
        <span>
          {count} of {total} recorded
        </span>
        <span>
          <Paperclip size={14} />
          {files} {files === 1 ? "source" : "sources"}
        </span>
      </div>
    </div>
  );
}

function Source({
  item,
  compact = false,
}: {
  item: Evidence;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const Icon =
    item.type === "photo"
      ? Camera
      : item.type === "audio"
        ? AudioLines
        : item.type === "note"
          ? StickyNote
          : FileText;
  const photo = item.dataUrl?.startsWith("data:image/") ? item.dataUrl : null;
  const unclear = item.quality !== "good" && item.quality !== "unchecked";
  return (
    <>
      <button
        type="button"
        className={compact ? "rb-chip" : "rb-source"}
        onClick={() => ref.current?.showModal()}
      >
        {photo && !compact ? (
          <img alt="" src={photo} />
        ) : (
          <Icon size={compact ? 15 : 20} />
        )}
        <span>
          {item.simulated ? "Sample · " : ""}
          {item.label}
          {!compact && (
            <small data-warn={unclear}>
              {item.type} · {item.quality}
            </small>
          )}
        </span>
        {!compact && <ChevronRight size={18} />}
      </button>
      <dialog
        className="rb-viewer"
        ref={ref}
        onClose={() => ref.current?.querySelector("audio")?.pause()}
        aria-label={item.label}
      >
        <header>
          <strong>{item.label}</strong>
          <button
            type="button"
            aria-label="Close source"
            onClick={() => ref.current?.close()}
          >
            <X size={19} />
          </button>
        </header>
        <div>
          <small>
            {item.simulated ? "Sample · " : ""}
            {item.type} · {item.quality}
          </small>
          {photo && (
            <PhotoProof src={photo} marks={item.photoReview?.marks ?? []} />
          )}
          {item.dataUrl?.startsWith("data:audio/") && (
            <audio preload="none" controls src={item.dataUrl} />
          )}
          {item.dataUrl?.startsWith("data:application/pdf") && (
            <a download={item.label + ".pdf"} href={item.dataUrl}>
              Download PDF
            </a>
          )}
          {item.transcript && <p>{item.transcript}</p>}
          {item.notes && item.notes !== item.transcript && <p>{item.notes}</p>}
          {!item.dataUrl && !item.notes && !item.transcript && (
            <p>Original file unavailable.</p>
          )}
          {item.extracted?.map((x, i) => (
            <p key={i}>
              {x.fieldId} · {String(x.value)}
            </p>
          ))}
        </div>
      </dialog>
    </>
  );
}

export function ReportBook({
  task,
  mode = "full",
  edit,
  disabled,
  children,
  footer,
  reviewer = false,
}: {
  reviewer?: boolean;
  footer?: ReactNode;
  task: Task;
  mode?: "full" | "evidence" | "report";
  edit?: (id: string) => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const pack = getPack(task.packId);
  const inputs =
    organizerPack(task.packId)?.config.steps.flatMap((s) => s.fields) ?? [];
  const files = task.evidence.filter((e) => !e.supersededBy);
  const fields = pack.fields.filter((f) => task.fields[f.id]?.value != null);
  const conflicts = task.conflicts.filter((c) => !c.resolved);
  const problems = files.filter((e) =>
    ["blurred", "dark", "glare", "unreadable"].includes(e.quality),
  );
  return (
    <div className="rb-book">
      <ReportBanner
        title={task.title}
        label={
          (task.synthetic ? "Practice · " : "") +
          (mode === "evidence"
            ? "Evidence"
            : task.state === "Reviewed"
              ? "Reviewed"
              : task.state === "Expert Review"
                ? "Submitted"
                : "Draft report")
        }
        count={fields.length}
        total={pack.fields.length}
        files={files.length}
      />
      {children}
      {conflicts.map((c) => (
        <p className="rb-warning" key={c.id}>
          <AlertCircle size={17} />
          Conflicting readings ·{" "}
          {pack.fields.find((f) => f.id === c.fieldId)?.label || c.fieldId}
        </p>
      ))}
      {problems.map((e) => (
        <p className="rb-warning" key={e.id}>
          {e.label} · {e.quality}
        </p>
      ))}
      {mode !== "evidence" && (
        <>
          <h3>{reviewer ? "Worker observations" : "What you recorded"}</h3>
          {!fields.length && !pack.fields.some((f) => f.required) && (
            <p>Answers will appear here as you work through the task.</p>
          )}
          {fields.map((f) => {
            const v = task.fields[f.id],
              input = inputs.find((x) => x.id === f.id);
            const required = input ? slots(input) : [];
            const linked = files.filter(
              (e) =>
                e.id === v.evidenceId ||
                (v.evidenceId && e.photoReview?.sourceId === v.evidenceId) ||
                required.some((s) => s.id === e.id),
            );
            return (
              <div className="rb-row" key={f.id}>
                <div>
                  <div>
                    <small>{f.label}</small>
                    <strong>
                      {String(v.value)} {v.unit || f.unit}
                    </strong>
                  </div>
                  {edit && (
                    <button
                      type="button"
                      className="rb-chip"
                      disabled={disabled}
                      onClick={() => edit(f.id)}
                      aria-label={"Edit " + f.label}
                    >
                      <Pencil size={14} />
                      Edit
                    </button>
                  )}
                </div>
                <small>
                  {v.state}
                  {v.confidence != null
                    ? " · " + Math.round(v.confidence * 100) + "% confidence"
                    : ""}
                </small>
                {v.evidenceId && !files.some((e) => e.id === v.evidenceId) && (
                  <p className="rb-warning">Source unavailable</p>
                )}
                {required
                  .filter((s) => !files.some((e) => e.id === s.id))
                  .map((s) => (
                    <p key={s.id} className="rb-warning">
                      Still needed · {s.label}
                    </p>
                  ))}
                {!!linked.length && (
                  <div className="rb-links">
                    {linked.map((e) => (
                      <Source compact key={e.id} item={e} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {pack.fields.some(
            (f) => f.required && task.fields[f.id]?.value == null,
          ) && (
            <div className="rb-row">
              <strong>Still to record</strong>
              {pack.fields
                .filter((f) => f.required && task.fields[f.id]?.value == null)
                .map((f) => (
                  <span key={f.id}>{f.label}</span>
                ))}
            </div>
          )}
        </>
      )}
      {mode !== "report" && (
        <>
          <h3>Attached evidence</h3>
          {!files.length && (
            <p>Notes, recordings and photos will appear here when added.</p>
          )}
          {files.map((e) => (
            <Source key={e.id} item={e} />
          ))}
        </>
      )}
      {footer}
    </div>
  );
}
