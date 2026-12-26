import type { Profession } from "./professions";

const text = (id: string, label: string) => ({
  id,
  label,
  type: "text",
  required: true,
});
const photo = (id: string, label: string) => ({
  ...text(id, label),
  evidence: [{ type: "photo", min: 1 }],
});
const count = (id: string, label: string, unit: string) => ({
  id,
  label,
  type: "number",
  required: true,
  integer: true,
  min: 0,
  max: 100000,
  unit,
});
const choice = (id: string, label: string, choices: string[]) => ({
  ...text(id, label),
  type: "choice",
  choices,
});
const sheet = (id: string, label: string, unit: string) => ({
  ...count(id, label, unit),
  evidence: [{ type: "document", min: 1 }],
});
const step = (
  id: string,
  title: string,
  instruction: string,
  ...fields: (ReturnType<typeof text> & {
    integer?: boolean;
    evidence?: { type: string; min: number }[];
  })[]
) => ({ id, title, instruction, fields });
function practice(
  id: string,
  title: string,
  steps: ReturnType<typeof step>[],
  unit?: string,
) {
  return {
    id,
    title,
    steps,
    synthetic: true,
    version: 1,
    organizer: "Kaarya AI practice",
    calculations: unit
      ? [
          {
            id: "difference",
            label: "Count minus record",
            op: "subtract",
            left: "observed",
            right: "listed",
            precision: 0,
            unit,
          },
        ]
      : [],
    rules: unit
      ? [
          {
            id: "compare",
            left: "difference",
            op: "eq",
            right: 0,
            severity: "review",
            message:
              "Counts differ. Check both sources and flag the difference for review.",
          },
        ]
      : [],
  };
}
export const practiceByRole: Record<Profession, ReturnType<typeof practice>> = {
  Doctor: practice(
    "clinic_stock",
    "Clinic supply handover",
    [
      step(
        "batch",
        "Identify the batch",
        "Use a fictional training label only. Keep patient records and faces out of the image.",
        photo("lot", "Dressing pack lot code"),
      ),
      step(
        "register",
        "Read the stock register",
        "Attach the practice register and copy the listed quantity.",
        sheet("listed", "Registered packs", "packs"),
      ),
      step(
        "inventory",
        "Count sealed packs",
        "Record only what you see. Leave suitability decisions to the reviewer.",
        count("observed", "Sealed dressing packs", "packs"),
      ),
    ],
    "packs",
  ),
  Plumber: practice("fixture", "Leaking fixture record", [
    step(
      "location",
      "Locate the fixture",
      "Give the fixture tag from the work order. Omit customer details.",
      text("tag", "Fixture tag"),
    ),
    step(
      "leak",
      "Document the visible issue",
      "Use the supplied photo. Identify where the water is visible without guessing its cause.",
      photo("spot", "Location of visible water"),
    ),
    step(
      "pattern",
      "Describe the flow",
      "Use the observation in the job notes.",
      choice("flow", "Observed flow", [
        "Drip",
        "Steady stream",
        "No visible flow",
        "Unclear",
      ]),
    ),
  ]),
  Electrician: practice(
    "switches",
    "Switch delivery check",
    [
      step(
        "label",
        "Read the carton label",
        "Use the sealed carton photo. Copy the model code.",
        photo("model", "Switch model code"),
      ),
      step(
        "packing",
        "Read the packing list",
        "Attach the sample packing list.",
        sheet("listed", "Expected boxes", "boxes"),
      ),
      step(
        "boxes",
        "Count the boxes",
        "Count sealed boxes in the delivery photo.",
        count("observed", "Boxes received", "boxes"),
        choice("seal", "Packaging", ["Intact", "Damaged", "Unclear"]),
      ),
    ],
    "boxes",
  ),
  "Maintenance technician": practice("pump_log", "Pump service log", [
    step(
      "plate",
      "Identify the pump",
      "Copy the asset code from the supplied nameplate photo.",
      photo("asset", "Pump ID"),
    ),
    step(
      "meter",
      "Read the hour meter",
      "Transcribe the display from the task photo.",
      {
        ...count("hours", "Runtime", "hours"),
        integer: false,
        evidence: [{ type: "photo", min: 1 }],
      },
    ),
    step(
      "record",
      "Record the log entry",
      "Copy the last service reference from the practice log. Do not assess machine condition.",
      {
        ...text("service", "Service reference"),
        evidence: [{ type: "document", min: 1 }],
      },
    ),
  ]),
  "Site inspector": practice(
    "markers",
    "Site marker inventory",
    [
      step(
        "area",
        "Identify the zone",
        "Use the overview photograph showing the zone marker.",
        photo("zone", "Zone code"),
      ),
      step(
        "plan",
        "Check the site sheet",
        "Attach the inventory sheet for that zone.",
        sheet("listed", "Listed cones", "cones"),
      ),
      step(
        "cones",
        "Count visible markers",
        "Count the cones visible in the overview. Leave compliance to the reviewer.",
        count("observed", "Visible cones", "cones"),
      ),
    ],
    "cones",
  ),
  "Field operator": practice("radio_return", "Radio kit return", [
    step(
      "radio",
      "Identify the radio",
      "Copy its serial from the return photo.",
      photo("serial", "Radio serial"),
    ),
    step(
      "kit",
      "Check accessories",
      "Compare the items shown in the open case.",
      count("batteries", "Battery count", "batteries"),
      choice("charger", "Charger visible", ["Yes", "No", "Unclear"]),
    ),
    step(
      "shift",
      "Record the handover",
      "Copy the shift code from the return sheet.",
      {
        ...text("shift_code", "Return shift"),
        evidence: [{ type: "document", min: 1 }],
      },
    ),
  ]),
  "Other field work": practice(
    "materials",
    "Materials handover",
    [
      step(
        "label",
        "Identify the shipment",
        "Use a package label without names or addresses.",
        photo("shipment", "Shipment code"),
      ),
      step(
        "slip",
        "Read the handover sheet",
        "Attach the practice sheet.",
        sheet("listed", "Listed packages", "packages"),
      ),
      step(
        "count",
        "Count packages",
        "Count only the packages in this handover.",
        count("observed", "Received packages", "packages"),
      ),
    ],
    "packages",
  ),
};
