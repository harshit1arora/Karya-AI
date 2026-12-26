"use client";
import { useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  BriefcaseBusiness,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Orbit,
  HardHat,
  Radio,
  Settings2,
  Stethoscope,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { professions, type Profession } from "@/lib/professions";
import { Companion, KitPreview } from "./Companion";
import { FieldPreview, type Example } from "./FieldPreview";
import "./companion-preview.css";

const examples: Record<
  Profession,
  Example & { icon: LucideIcon; question: string }
> = {
  Doctor: {
    icon: Stethoscope,
    title: "Clinic supply handover",
    question: "How many sealed packs did you count?",
    note: "I counted 24 sealed dressing packs.",
    field: "Sealed packs",
    value: "24",
    photo:
      "The lot code is out of focus. Retake the label photo without any patient details.",
    issue:
      "The register lists 26 packs. The spoken count is 24. Ask the reviewer to check the difference.",
  },
  Plumber: {
    icon: Wrench,
    title: "Leaking fixture",
    question: "Where can you see the water dripping?",
    note: "Water is dripping from the base of tap B12.",
    field: "Visible water",
    value: "Tap B12, base",
    photo:
      "The tap base is cropped out. Include the base and fixture tag in the photo.",
    issue:
      "The work order names B21, but the photo shows B12. Check the fixture tag with the reviewer.",
  },
  Electrician: {
    icon: Zap,
    title: "Switch delivery",
    question: "How many switch boxes arrived?",
    note: "We received 18 boxes of switches.",
    field: "Boxes received",
    value: "18",
    photo:
      "Glare hides the model code. Add a clearer photo of the carton label.",
    issue:
      "The packing list shows 20 boxes. The worker counted 18. Flag the difference for review.",
  },
  "Maintenance technician": {
    icon: Settings2,
    title: "Pump service log",
    question: "What does the hour meter show?",
    note: "The pump meter reads 842 hours.",
    field: "Pump runtime",
    value: "842 hours",
    photo:
      "The final digit is blurred. Add a sharper photo of the meter display.",
    issue:
      "The meter photo shows 842 hours and the log says 824. Ask the reviewer to compare both sources.",
  },
  "Site inspector": {
    icon: HardHat,
    title: "Site marker inventory",
    question: "How many cones are visible in zone A?",
    note: "I can see 12 cones in zone A.",
    field: "Visible cones",
    value: "12",
    photo:
      "The zone marker is outside the frame. Include it in the overview photo.",
    issue:
      "The site sheet lists 14 cones. Only 12 are visible. Send both records to the reviewer.",
  },
  "Field operator": {
    icon: Radio,
    title: "Radio kit return",
    question: "What came back with the radio?",
    note: "Two batteries came back with the radio.",
    field: "Batteries returned",
    value: "2",
    photo:
      "The case is closed in this photo. Add an image showing the returned accessories.",
    issue:
      "The return sheet lists three batteries. The note says two. Ask the reviewer to check the kit.",
  },
  "Other field work": {
    icon: BriefcaseBusiness,
    title: "Materials handover",
    question: "How many packages did you receive?",
    note: "I received nine packages this morning.",
    field: "Packages received",
    value: "9",
    photo:
      "The shipment code is unreadable. Add a clear image with personal details out of frame.",
    issue:
      "The handover sheet lists ten packages. The worker reported nine. Flag the difference for review.",
  },
};
export function CompanionPreview() {
  const [role, pick] = useState<Profession>("Doctor");
  const [person, choose] = useState<"Mira" | "Arin">("Mira");
  const mouth = useRef({ open: 0, round: 0 });
  const sample = examples[role];
  const cycle = (delta: number) =>
    pick(
      professions[
        (professions.indexOf(role) + delta + professions.length) %
          professions.length
      ],
    );
  function remember() {
    try {
      sessionStorage.setItem(
        "kaarya:guest-preview",
        JSON.stringify({ profession: role, character: person, at: Date.now() }),
      );
    } catch {
      /* Setup also works without storage. */
    }
  }
  return (
    <>
      <section className="showcase" aria-label="Meet your field copilot">
        <div className="showcase-inner">
          <div className="intro">
            <div className="hero-label">Voice &amp; vision copilot</div>
            <h1>
              Fieldwork, <br />
              meet <span>{person}.</span>
            </h1>
            <p>
              Describe what you see. {person} guides you through your checklist,
              links photos to your notes and prepares a report for expert
              review.
            </p>
            <div className="try-actions">
              <form action="/api/account" method="post" onSubmit={remember}>
                <input type="hidden" name="mode" value="guest" />
                <input type="hidden" name="start" value="setup" />
                <button>
                  Try {person} <ArrowRight size={19} />
                </button>
              </form>
              <a href="#preview">
                See an example <ArrowDownRight size={17} />
              </a>
            </div>
            <small>
              No sign-up needed &middot; Hindi, English &amp; Hinglish
            </small>
          </div>
          <div className="model-studio">
            <div
              className="model-choices"
              role="group"
              aria-label="Choose a companion"
            >
              {(["Mira", "Arin"] as const).map((n) => (
                <button
                  key={n}
                  aria-pressed={n === person}
                  onClick={() => choose(n)}
                >
                  <KitPreview name={n} profession={role} />
                  {n}
                </button>
              ))}
            </div>
            <div className="studio-space">
              <div className="studio-disc" aria-hidden="true" />
              <button
                aria-label="Previous profession"
                onClick={() => cycle(-1)}
              >
                <ChevronLeft />
              </button>
              <div className="studio-bust" key={role + person}>
                <Companion name={person} profession={role} mouth={mouth} />
              </div>
              <button aria-label="Next profession" onClick={() => cycle(1)}>
                <ChevronRight />
              </button>
            </div>
            <div
              className="sample-caption"
              aria-live="polite"
              aria-atomic="true"
            >
              <div>
                <strong>
                  <i
                    key={person + role}
                    aria-hidden="true"
                    className="prompt-signal"
                  >
                    {[7, 13, 18, 10, 15, 7].map((height, i) => (
                      <b
                        key={i}
                        style={{ height, animationDelay: i * 75 + "ms" }}
                      />
                    ))}
                  </i>
                  {person} &middot; {role}
                </strong>
                <span>Example</span>
              </div>
              <p>{sample.question}</p>
            </div>
            <div className="turn-hint">
              <Orbit size={15} /> Drag to rotate
            </div>
          </div>
          <div
            className="profession-bar"
            role="group"
            aria-label="Choose a profession"
          >
            {professions.map((r) => {
              const Icon = examples[r].icon;
              return (
                <button
                  key={r}
                  aria-pressed={role === r}
                  onClick={() => pick(r)}
                >
                  <Icon size={21} />
                  {r}
                </button>
              );
            })}
          </div>
          <label className="profession-picker">
            <sample.icon size={19} />
            <select
              aria-label="Choose a profession"
              value={role}
              onChange={(e) => pick(e.target.value as Profession)}
            >
              {professions.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <ChevronDown size={17} />
          </label>
        </div>
      </section>
      <FieldPreview key={role} role={role} sample={sample} />
    </>
  );
}
