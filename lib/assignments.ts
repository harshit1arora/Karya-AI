import type { Profession } from "./professions";
import type { Task } from "./types";
export type Job = {
  key: string;
  title: string;
  item: string;
  document: string;
  site: string;
  hint: string;
  color: string;
};
export const jobs: Record<Profession, Job> = {
  Doctor: {
    key: "clinic",
    title: "Clinic supply handover",
    item: "sealed dressing packs",
    document: "stock register",
    site: "Clinic supply room",
    hint: "Use practice supplies only. Keep patient names, faces and records out of your notes and photos.",
    color: "#a3e5dd",
  },
  Plumber: {
    key: "fittings",
    title: "Pipe fitting delivery",
    item: "elbow fittings",
    document: "delivery slip",
    site: "Plumbing store",
    hint: "Count loose fittings from this delivery only. Keep the size label visible.",
    color: "#9ccaff",
  },
  Electrician: {
    key: "electrical",
    title: "Electrical parts receipt",
    item: "boxed switches",
    document: "packing list",
    site: "Electrical store",
    hint: "Use boxed stock only. Include the product code in the photo.",
    color: "#ffcf70",
  },
  "Maintenance technician": {
    key: "pump",
    title: "Equipment inspection",
    item: "equipment",
    document: "service log",
    site: "Workshop",
    hint: "Follow the assigned inspection checklist.",
    color: "#c4efa2",
  },
  "Site inspector": {
    key: "site",
    title: "Site marker inventory",
    item: "marker cones",
    document: "site inventory sheet",
    site: "Site store",
    hint: "Include the whole marked group in one photo.",
    color: "#ffc59a",
  },
  "Field operator": {
    key: "field",
    title: "Field kit return",
    item: "returned tool cases",
    document: "return sheet",
    site: "Dispatch desk",
    hint: "Include only the cases returned on this shift.",
    color: "#b7c8ff",
  },
  "Other field work": {
    key: "general",
    title: "Materials handover",
    item: "labelled packages",
    document: "handover sheet",
    site: "Receiving desk",
    hint: "Count the packages in this handover only.",
    color: "#dad1fa",
  },
};
export function prompts(j: Job) {
  return [
    "Photograph the " + j.item,
    "Record how many " + j.item + " you see",
    "Check the " + j.document,
    "Review your report",
  ];
}
export function nextAction(t?: Task) {
  if (t?.state === "Reviewed") return "View reviewed report";
  if (t?.state === "Expert Review") return "View submitted report";
  if (t?.changeRequest && t.stepStatus[t.changeRequest.stepId] !== "completed")
    return "Fix requested step";
  if (t?.currentStepId === "R4") return "Review report";
  return t ? "Continue" : "Start";
}
export function pumpNext(tasks: Task[], active?: string | null) {
  const open = tasks.filter(
    (t) => !["Expert Review", "Reviewed"].includes(t.state),
  );
  return (
    open.find((t) => t.changeRequest) ??
    open.find((t) => t.id === active) ??
    open[0]
  );
}
