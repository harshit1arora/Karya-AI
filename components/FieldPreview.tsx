"use client";
import { useState } from "react";
import { Check, Mic, Camera, ClipboardCheck, CircleAlert } from "lucide-react";
export type Example = {
  title: string;
  note: string;
  field: string;
  value: string;
  photo: string;
  issue: string;
};
export function FieldPreview({
  role,
  sample,
}: {
  role: string;
  sample: Example;
}) {
  const [index, choose] = useState(0);
  const steps = [
    {
      label: "Field note",
      icon: Mic,
      source: "Spoken observation",
      observation: sample.note,
      result: sample.field,
      value: sample.value,
    },
    {
      label: "Photo check",
      icon: Camera,
      source: "Photo quality check",
      observation: sample.photo,
      result: "Evidence status",
      value: "Retake requested",
    },
    {
      label: "Review",
      icon: ClipboardCheck,
      source: "Unresolved question",
      observation: sample.issue,
      result: "Review status",
      value: "Awaiting review",
    },
  ];
  const step = steps[index];
  return (
    <section id="preview" className="product-section preview-section">
      <div>
        <small className="section-label">Example &middot; {role}</small>
        <h2>See how a note becomes evidence.</h2>
        <p>Follow one observation from the field to expert review.</p>
        <div className="preview-controls">
          {steps.map(({ label, icon: Icon }, i) => (
            <button
              key={label}
              aria-pressed={i === index}
              onClick={() => choose(i)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      </div>
      <article className="sample-record" aria-live="polite">
        <small className="section-label">Sample task</small>
        <h3>{sample.title}</h3>
        <div className="sample-note">
          <small>{step.source}</small>
          <p>{step.observation}</p>
        </div>
        <footer>
          {index === 0 ? <Check size={16} /> : <CircleAlert size={16} />}
          {step.result}
          <strong>{step.value}</strong>
        </footer>
      </article>
    </section>
  );
}
