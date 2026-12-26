import { professionOf, type Profession } from "./professions";

// Highlight matching assignments, never hide work or change organizer rules.
const roles: Record<Profession, { matches: RegExp; tip: string }> = {
  Doctor: {
    matches: /\b(clinic|clinical|medical|dressing|hospital)\b/i,
    tip: "Keep patient names, records and faces out of evidence.",
  },
  Plumber: {
    matches: /\b(plumbing|tap|pipe|leak|fixture|drain)\b/i,
    tip: "Include the fixture tag and the visible location of any leak.",
  },
  Electrician: {
    matches: /\b(electrical|voltage|switch|wiring|kwh|circuit)\b/i,
    tip: "Copy units and equipment labels exactly as shown in the supplied evidence.",
  },
  "Maintenance technician": {
    matches: /\b(maintenance|service|pump|machine|motor)\b/i,
    tip: "Match asset IDs across the service log and equipment photos.",
  },
  "Site inspector": {
    matches: /\b(site|zone|construction|marker|inspection)\b/i,
    tip: "Check the zone reference before linking a site photo.",
  },
  "Field operator": {
    matches: /\b(field|radio|shift|dispatch|kit)\b/i,
    tip: "Check kit numbers and shift references against the return sheet.",
  },
  "Other field work": {
    matches: /\b(materials|shipment|delivery|handover)\b/i,
    tip: "Match the work order reference to your evidence.",
  },
};
export function roleTasks(role: string) {
  return roles[professionOf(role)];
}
