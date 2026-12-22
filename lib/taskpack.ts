import {organizerPack} from "./organizer";
import {consultPack} from "./consult";
import {practicePacks} from "./handover";
import type { TaskPack } from "./types";

// ---------------------------------------------------------------------------
// SYNTHETIC organizer-issued task pack.
// The master spec requires: "Do not invent official checklist requirements or
// safety thresholds." Every number below is therefore labelled synthetic and
// lives in one place so a real organizer pack can replace this file verbatim
// (the UI is schema-driven off these arrays).
// ---------------------------------------------------------------------------

export const SERVICE_INTERVAL_HOURS = 2000; // supplied by organizer (synthetic)
export const SOFT_TEMP_LIMIT_C = 90; // supplied advisory threshold (synthetic)
export const SOFT_VIBRATION_LIMIT = 11.2; // ISO-style advisory (synthetic)

export const TASK_PACK: TaskPack = {
  id: "pack-motor-inspection",
  version: "1.3.0-synthetic",
  title: "Rotating Equipment Condition Inspection",
  subtitle: "Pump / motor set — pre-service condition capture",
  organizer: "SYNTHETIC DEMO PACK — not an official EY or organizer checklist",
  taskType: "condition-inspection",
  synthetic: true,

  steps: [
    {
      id: "S1",
      order: 1,
      title: "Confirm site and equipment identity",
      titleHi: "साइट और उपकरण की पहचान की पुष्टि करें",
      instruction:
        "Confirm you are at the assigned site and read the equipment ID from the nameplate.",
      instructionHi:
        "पुष्टि करें कि आप सही साइट पर हैं और नेमप्लेट से उपकरण आईडी पढ़ें।",
      fieldIds: ["site_confirmed", "equipment_id", "asset_tag"],
      evidenceRequired: [],
      dependsOn: [],
      mandatory: true,
    },
    {
      id: "S2",
      order: 2,
      title: "Capture equipment photographs",
      titleHi: "उपकरण की तस्वीरें लें",
      instruction:
        "Take one wide photograph of the equipment and one close photograph of the nameplate.",
      instructionHi:
        "उपकरण की एक चौड़ी तस्वीर और नेमप्लेट की एक नज़दीकी तस्वीर लें।",
      fieldIds: [],
      evidenceRequired: [
        { type: "photo", label: "Equipment wide shot", min: 1 },
        { type: "photo", label: "Nameplate close-up", min: 1 },
      ],
      dependsOn: ["S1"],
      mandatory: true,
    },
    {
      id: "S3",
      order: 3,
      title: "Record visible observations",
      titleHi: "दिखने वाली बातें दर्ज करें",
      instruction:
        "Describe what you can see: leakage, corrosion, loose fittings, damage. Speak naturally.",
      instructionHi:
        "जो दिख रहा है उसे बोलिए: रिसाव, जंग, ढीले फिटिंग, क्षति। अपनी भाषा में बोलें।",
      fieldIds: ["oil_leakage"],
      evidenceRequired: [{ type: "photo", label: "Leak area photograph", min: 1 }],
      dependsOn: ["S2"],
      mandatory: true,
    },
    {
      id: "S4",
      order: 4,
      title: "Record supplied measurements",
      titleHi: "दिए गए माप दर्ज करें",
      instruction:
        "Read out the gauge values: motor temperature, supply voltage and vibration level.",
      instructionHi:
        "गेज के मान बोलिए: मोटर तापमान, सप्लाई वोल्टेज और कंपन स्तर।",
      fieldIds: ["motor_temperature", "supply_voltage", "vibration"],
      evidenceRequired: [{ type: "photo", label: "Gauge / display reading", min: 1 }],
      dependsOn: ["S2"],
      mandatory: true,
    },
    {
      id: "S5",
      order: 5,
      title: "Review supporting documents",
      titleHi: "सहायक दस्तावेज़ देखें",
      instruction:
        "Open the service log document in the task pack and confirm run hours since last service.",
      instructionHi:
        "टास्क पैक में सर्विस लॉग दस्तावेज़ खोलें और पिछली सर्विस के बाद के घंटे जाँचें।",
      fieldIds: ["run_hours", "insulation_resistance", "remaining_service_hours"],
      evidenceRequired: [{ type: "document", label: "Service log page", min: 1 }],
      dependsOn: ["S1"],
      mandatory: true,
    },
    {
      id: "S6",
      order: 6,
      title: "Validate observations and calculations",
      titleHi: "अवलोकन और गणना जाँचें",
      instruction:
        "The copilot runs the organizer's rules. You confirm anything it flags.",
      instructionHi:
        "कोपायलट आयोजक के नियम चलाता है। जो भी फ्लैग हो, आप उसकी पुष्टि करें।",
      fieldIds: [],
      evidenceRequired: [],
      dependsOn: ["S3", "S4", "S5"],
      mandatory: true,
    },
    {
      id: "S7",
      order: 7,
      title: "Resolve missing or contradictory evidence",
      titleHi: "गायब या विरोधाभासी साक्ष्य सुलझाएँ",
      instruction:
        "Retake unclear evidence or confirm which observation is correct. Nothing is auto-resolved.",
      instructionHi:
        "अस्पष्ट साक्ष्य दोबारा लें या पुष्टि करें कौन सा अवलोकन सही है। कुछ भी अपने आप तय नहीं होता।",
      fieldIds: ["worker_remarks"],
      evidenceRequired: [],
      dependsOn: ["S6"],
      mandatory: true,
    },
    {
      id: "S8",
      order: 8,
      title: "Prepare the review dossier",
      titleHi: "समीक्षा डोज़ियर तैयार करें",
      instruction:
        "Generate the evidence-backed dossier. Any professional conclusion is escalated to a reviewer.",
      instructionHi:
        "साक्ष्य-आधारित डोज़ियर बनाएँ। कोई भी पेशेवर निष्कर्ष समीक्षक को भेजा जाएगा।",
      fieldIds: [],
      evidenceRequired: [],
      dependsOn: ["S7"],
      mandatory: true,
    },
  ],

  fields: [
    {
      id: "site_confirmed",
      label: "Site confirmed",
      labelHi: "साइट की पुष्टि",
      type: "boolean",
      required: true,
      stepId: "S1",
      sourceKind: "reported",
      help: "Worker confirms the site matches the assignment.",
    },
    {
      id: "equipment_id",
      label: "Equipment ID",
      labelHi: "उपकरण आईडी",
      type: "text",
      required: true,
      stepId: "S1",
      sourceKind: "measured",
      help: "Read from the nameplate. Never guessed.",
    },
    {
      id: "asset_tag",
      label: "Asset tag",
      labelHi: "एसेट टैग",
      type: "text",
      required: false,
      stepId: "S1",
      sourceKind: "measured",
    },
    {
      id: "oil_leakage",
      label: "Oil leakage",
      labelHi: "तेल रिसाव",
      type: "enum",
      required: true,
      stepId: "S3",
      sourceKind: "reported",
      enumOptions: ["none", "minor", "major"],
      help: "none / minor / major — worker observation only.",
    },
    {
      id: "motor_temperature",
      label: "Motor temperature",
      labelHi: "मोटर तापमान",
      type: "number",
      unit: "°C",
      required: true,
      stepId: "S4",
      sourceKind: "measured",
      range: { min: 0, max: 150, softMax: SOFT_TEMP_LIMIT_C },
    },
    {
      id: "supply_voltage",
      label: "Supply voltage",
      labelHi: "सप्लाई वोल्टेज",
      type: "number",
      unit: "V",
      required: true,
      stepId: "S4",
      sourceKind: "measured",
      range: { min: 350, max: 450 },
    },
    {
      id: "vibration",
      label: "Vibration level",
      labelHi: "कंपन स्तर",
      type: "number",
      unit: "mm/s",
      required: true,
      stepId: "S4",
      sourceKind: "measured",
      range: { min: 0, max: 20, softMax: SOFT_VIBRATION_LIMIT },
    },
    {
      id: "run_hours",
      label: "Run hours since last service",
      labelHi: "पिछली सर्विस के बाद घंटे",
      type: "number",
      unit: "h",
      required: true,
      stepId: "S5",
      sourceKind: "measured",
      range: { min: 0, max: 100000 },
      help: "From the service log document only.",
    },
    {
      id: "insulation_resistance",
      label: "Insulation resistance",
      labelHi: "इंसुलेशन प्रतिरोध",
      type: "number",
      unit: "MΩ",
      required: false,
      stepId: "S5",
      sourceKind: "measured",
      range: { min: 0, max: 1000 },
      help: "From the supplied test sheet. Optional in this synthetic pack.",
    },
    {
      id: "remaining_service_hours",
      label: "Remaining service hours",
      labelHi: "शेष सर्विस घंटे",
      type: "number",
      unit: "h",
      required: true,
      stepId: "S5",
      sourceKind: "calculated",
      formula: {
        expression: "SERVICE_INTERVAL_HOURS - run_hours",
        inputs: ["run_hours"],
        description: `Organizer-supplied interval (${SERVICE_INTERVAL_HOURS} h) minus run hours since last service.`,
      },
    },
    {
      id: "temperature_margin",
      label: "Temperature margin to advisory limit",
      labelHi: "तापमान सीमा से अंतर",
      type: "number",
      unit: "°C",
      required: false,
      stepId: "S6",
      sourceKind: "calculated",
      formula: {
        expression: `${SOFT_TEMP_LIMIT_C} - motor_temperature`,
        inputs: ["motor_temperature"],
        description: `Advisory soft limit (${SOFT_TEMP_LIMIT_C} °C) minus measured temperature.`,
      },
    },
    {
      id: "worker_remarks",
      label: "Worker remarks",
      labelHi: "कर्मचारी टिप्पणी",
      type: "text",
      required: false,
      stepId: "S7",
      sourceKind: "reported",
    },
  ],

  authorityBoundaries: [
    "Whether the equipment is safe to operate or fit for continued service.",
    "Structural, electrical, mechanical or fire safety certification.",
    "Legal, financial, medical or insurance decisions.",
    "Approval to override an organizer-supplied limit.",
  ],

  escalationTriggers: [
    "safe",
    "safety",
    "certify",
    "certificate",
    "approve",
    "approval",
    "fit for use",
    "fit for service",
    "can we run it",
    "is it ok to operate",
    "sign off",
    "sign-off",
    "clear it",
    "surakshit",
    "suraksha",
    "प्रमाणित",
    "सुरक्षित",
    "मंजूरी",
    "अनुमति",
    "चला सकते हैं",
    "theek hai kya",
    "ঠিক আছে কি",
    "பாதுகாப்பானதா",
    "సురక్షితమా",
  ],

  calculations: [
    {
      id: "calc-remaining",
      label: "Remaining service hours",
      expression: "SERVICE_INTERVAL_HOURS - run_hours",
      inputs: ["run_hours"],
      description: "Interval supplied by the organizer minus recorded run hours.",
    },
    {
      id: "calc-margin",
      label: "Temperature margin",
      expression: `${SOFT_TEMP_LIMIT_C} - motor_temperature`,
      inputs: ["motor_temperature"],
      description: "Distance from the advisory soft limit. Informational only — not a verdict.",
    },
  ],
};

export function getPack(packId: string): TaskPack {
  const configured=organizerPack(packId);
  if(configured)return configured;
  if(packId===consultPack.id)return consultPack;
  return practicePacks.find(p=>p.id===packId)??TASK_PACK;
}

export function getField(fieldId: string) {
  return TASK_PACK.fields.find((f) => f.id === fieldId);
}

export function getStep(stepId: string) {
  return TASK_PACK.steps.find((s) => s.id === stepId);
}
