import { TASK_PACK } from "./taskpack";
import { detectConflicts } from "./rules";
import { renderSyntheticPhoto, type Defect, type PhotoKind } from "./demo-images";
import type { Evidence, FieldValue, Task } from "./types";

// ---------------------------------------------------------------------------
// Synthetic demo data. Every task is flagged `synthetic: true` and the UI
// shows a "SYNTHETIC DEMO DATA" chip wherever it is displayed.
// ---------------------------------------------------------------------------

const T0 = new Date("2026-12-09T08:40:00+05:30").getTime();
const iso = (mins: number) => new Date(T0 + mins * 60_000).toISOString();

function photo(
  id: string,
  stepId: string,
  kind: PhotoKind,
  defect: Defect,
  label: string,
  mins: number,
  notes?: string,
  reading?: number,
): Evidence {
  const shot = renderSyntheticPhoto(kind, defect, reading);
  return {
    id,
    type: kind === "doc" ? "document" : "photo",
    label,
    stepId,
    capturedAt: iso(mins),
    dataUrl: shot.dataUrl,
    quality: shot.metrics.verdict,
    qualityMetrics: shot.metrics,
    service: "vision-ocr",
    version: 1,
    notes,
    simulated: true,
    synth: { kind, defect, reading },
  };
}

function fv(partial: Partial<FieldValue> & { fieldId: string }): FieldValue {
  return {
    value: null,
    sourceKind: "measured",
    confidence: null,
    state: "missing",
    ...partial,
  };
}

function baseTask(over: Partial<Task> & { id: string; code: string; title: string }): Task {
  const stepStatus = Object.fromEntries(TASK_PACK.steps.map((s) => [s.id, "not-started"])) as Task["stepStatus"];
  const { id, code, title, ...rest } = over;
  return {
    id,
    code,
    title,
    packId: TASK_PACK.id,
    packVersion: TASK_PACK.version,
    site: "Plot 14, MIDC Phase II",
    location: "Pune, Maharashtra",
    priority: "normal",
    state: "Assigned",
    assignee: "Ravi Kumar",
    assigneeId: "W-2291",
    createdAt: iso(0),
    updatedAt: iso(0),
    dueAt: iso(600),
    stepStatus,
    currentStepId: "S1",
    fields: {},
    evidence: [],
    conflicts: [],
    escalations: [],
    messages: [],
    audit: [],
    reviewer: {},
    synthetic: true,
    ...rest,
  };
}

function audit(id: string, mins: number, actor: string, role: Task["audit"][number]["role"], action: string, detail?: string) {
  return {
    id,
    at: iso(mins),
    actor,
    role,
    action,
    detail,
  };
}

// --------------------------------------------------------------------------
// Task 1 — the guided demo task: in progress, three open problems.
// --------------------------------------------------------------------------
function taskOne(): Task {
  const evidence: Evidence[] = [
    photo("E-001", "S2", "wide", "none", "Equipment wide shot", 6),
    photo("E-002", "S2", "nameplate", "none", "Nameplate close-up", 8),
    photo("E-005", "S3", "leak", "none", "Leak area photograph", 14, "leak-visible"),
    photo("E-003", "S4", "gauge", "blur", "Gauge / display reading", 21),
    photo("E-006", "S5", "doc", "none", "Service log page", 33),
  ];

  const audio: Evidence = {
    id: "E-004",
    type: "audio",
    label: "Spoken measurement note",
    stepId: "S4",
    capturedAt: iso(19),
    quality: "good",
    service: "sarvam-stt",
    version: 1,
    transcript:
      "Motor ka temperature seventy-eight degrees Celsius hai, supply voltage 412 volt, aur vibration 13.4 mm/s dikh raha hai.",
    transcriptLang: "hi-IN",
    simulated: true,
    extracted: [
      { fieldId: "motor_temperature", value: 78, unit: "°C", confidence: 0.94, matchedText: "seventy-eight degrees Celsius", rule: "temperature/unit-explicit" },
      { fieldId: "supply_voltage", value: 412, unit: "V", confidence: 0.93, matchedText: "412 volt", rule: "voltage/unit-explicit" },
      { fieldId: "vibration", value: 13.4, unit: "mm/s", confidence: 0.92, matchedText: "13.4 mm/s", rule: "vibration/unit-explicit" },
    ],
  };

  const form: Evidence = {
    id: "E-007",
    type: "form",
    label: "Digital task pack — meter entry sheet",
    stepId: "S4",
    capturedAt: iso(17),
    quality: "good",
    service: "worker-entry",
    version: 1,
    simulated: true,
    extracted: [
      { fieldId: "motor_temperature", value: 87, unit: "°C", confidence: 0.99, matchedText: "typed entry: 87", rule: "form/typed-entry" },
    ],
  };

  const fields: Record<string, FieldValue> = {
    site_confirmed: fv({ fieldId: "site_confirmed", value: "true", state: "confirmed", sourceKind: "reported", confidence: 0.85, evidenceId: "E-001", confirmedBy: "worker" }),
    equipment_id: fv({ fieldId: "equipment_id", value: "PMP-2041", state: "ai-extracted", confidence: 0.9, evidenceId: "E-002" }),
    asset_tag: fv({ fieldId: "asset_tag" }),
    oil_leakage: fv({
      fieldId: "oil_leakage",
      value: "none",
      state: "ai-extracted",
      sourceKind: "reported",
      confidence: 0.9,
      evidenceId: "E-004",
      transcript: "Koi leakage nahi hai, sab theek dikh raha hai.",
    }),
    motor_temperature: fv({
      fieldId: "motor_temperature",
      value: 78,
      unit: "°C",
      state: "ai-extracted",
      confidence: 0.94,
      evidenceId: "E-004",
      transcript: "Motor ka temperature seventy-eight degrees Celsius hai",
      span: [4, 9],
      alternates: [{ value: 87, evidenceId: "E-007", unit: "°C" }],
    }),
    supply_voltage: fv({ fieldId: "supply_voltage", value: 412, unit: "V", state: "ai-extracted", confidence: 0.93, evidenceId: "E-004", span: [11, 16] }),
    vibration: fv({ fieldId: "vibration", value: 13.4, unit: "mm/s", state: "ai-extracted", confidence: 0.92, evidenceId: "E-004", span: [17, 22] }),
    run_hours: fv({ fieldId: "run_hours", value: 1620, unit: "h", state: "confirmed", confidence: 0.97, evidenceId: "E-006", confirmedBy: "worker" }),
    insulation_resistance: fv({ fieldId: "insulation_resistance", value: 55, unit: "MΩ", state: "confirmed", confidence: 0.95, evidenceId: "E-006" }),
    remaining_service_hours: fv({ fieldId: "remaining_service_hours", value: 380, unit: "h", state: "unverified", sourceKind: "calculated", confidence: null }),
    temperature_margin: fv({ fieldId: "temperature_margin", value: 12, unit: "°C", state: "unverified", sourceKind: "calculated", confidence: null }),
    worker_remarks: fv({ fieldId: "worker_remarks" }),
  };

  const t = baseTask({
    id: "t1",
    code: "KA-1042",
    title: "Pump P-14 — condition inspection",
    priority: "high",
    state: "In Progress",
    currentStepId: "S4",
    stepStatus: {
      S1: "completed",
      S2: "completed",
      S3: "completed",
      S4: "evidence-required",
      S5: "completed",
      S6: "not-started",
      S7: "not-started",
      S8: "not-started",
    },
    fields,
    evidence: [...evidence, audio, form].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt)),
    messages: [
      {
        id: "m1",
        role: "copilot",
        kind: "prompt",
        text: "नमस्ते रवि जी। यह पंप P-14 का निरीक्षण है। सबसे पहले साइट और उपकरण की पहचान की पुष्टि करें।",
        at: iso(2),
        stepId: "S1",
        lang: "hi-IN",
      },
      {
        id: "m2",
        role: "worker",
        kind: "transcript",
        text: "Haan main site par hoon. Equipment ID PMP dash 2041 hai.",
        at: iso(3),
        stepId: "S1",
        lang: "hi-IN",
        simulated: true,
      },
      {
        id: "m3",
        role: "copilot",
        kind: "confirmation",
        text: "Equipment ID PMP-2041 दर्ज किया — नेमप्लेट की तस्वीर से मिलान हो गया। अब दो तस्वीरें लें।",
        at: iso(4),
        stepId: "S2",
      },
      {
        id: "m4",
        role: "copilot",
        kind: "warning",
        text: "यह तस्वीर पढ़ने लायक नहीं है — गेज की रीडिंग सत्यापित नहीं हो सकती। बेहतर रोशनी में दोबारा लें।",
        at: iso(22),
        stepId: "S4",
        evidenceId: "E-003",
      },
    ],
    audit: [
      audit("A-01", 1, "Ravi Kumar", "worker", "Task opened", "Assigned → In Progress"),
      audit("A-02", 6, "Ravi Kumar", "worker", "Evidence captured", "E-001 wide shot"),
      audit("A-03", 8, "Ravi Kumar", "worker", "Evidence captured", "E-002 nameplate"),
      audit("A-04", 9, "vision-ocr", "system", "Field extracted", "equipment_id=PMP-2041 from E-002"),
      audit("A-05", 19, "sarvam-stt", "system", "Transcript captured", "E-004 hi-IN code-mixed"),
      audit("A-06", 21, "vision-ocr", "system", "Quality check failed", "E-003 blurred (Laplacian variance below threshold)"),
      audit("A-07", 24, "rules-engine", "system", "Validation run", "3 blocking issues"),
    ],
  });

  t.conflicts = detectConflicts(t);
  return t;
}

// --------------------------------------------------------------------------
// Task 2 — fresh assignment.
// --------------------------------------------------------------------------
function taskTwo(): Task {
  return baseTask({
    id: "t2",
    code: "KA-1043",
    title: "Pump P-22 — condition inspection",
    site: "Plot 22, Chakan Industrial Area",
    location: "Pune, Maharashtra",
    priority: "normal",
    state: "Assigned",
    currentStepId: "S1",
    dueAt: iso(1440),
    audit: [audit("B-01", 0, "Coordinator", "system", "Task assigned", "W-2291 ← KA-1043")],
  });
}

// --------------------------------------------------------------------------
// Task 3 — awaiting expert review, with an open escalation.
// --------------------------------------------------------------------------
function taskThree(): Task {
  const evidence: Evidence[] = [
    photo("E-101", "S2", "wide", "none", "Equipment wide shot", -180),
    photo("E-102", "S2", "nameplate", "none", "Nameplate close-up", -178),
    photo("E-103", "S3", "leak", "none", "Leak area photograph", -170, "leak-visible"),
    photo("E-104", "S4", "gauge", "none", "Gauge / display reading", -160, undefined, 92),
    {id:"E-106",type:"note",label:"Worker remarks",stepId:"S3",capturedAt:iso(-170),quality:"good",service:"worker-entry",version:1,simulated:true,transcript:"Slight seep at the gland; bearing noise on DE side."},
    photo("E-105", "S5", "doc", "none", "Service log page", -150),
  ];

  const fields: Record<string, FieldValue> = {
    site_confirmed: fv({ fieldId: "site_confirmed", value: "true", state: "confirmed", sourceKind: "reported", confidence: 0.85, evidenceId: "E-101", confirmedBy: "worker" }),
    equipment_id: fv({ fieldId: "equipment_id", value: "PMP-1988", state: "confirmed", confidence: 0.92, evidenceId: "E-102", confirmedBy: "worker" }),
    asset_tag: fv({ fieldId: "asset_tag", value: "AST-4471", state: "confirmed", confidence: 0.88, evidenceId: "E-102", confirmedBy: "worker" }),
    oil_leakage: fv({ fieldId: "oil_leakage", value: "minor", state: "confirmed", sourceKind: "reported", confidence: 0.86, evidenceId: "E-103", confirmedBy: "worker" }),
    motor_temperature: fv({ fieldId: "motor_temperature", value: 92, unit: "°C", state: "confirmed", confidence: 0.96, evidenceId: "E-104", confirmedBy: "worker" }),
    supply_voltage: fv({ fieldId: "supply_voltage", value: 408, unit: "V", state: "confirmed", confidence: 0.94, evidenceId: "E-104", confirmedBy: "worker" }),
    vibration: fv({ fieldId: "vibration", value: 9.1, unit: "mm/s", state: "confirmed", confidence: 0.9, evidenceId: "E-104", confirmedBy: "worker" }),
    run_hours: fv({ fieldId: "run_hours", value: 1980, unit: "h", state: "confirmed", confidence: 0.97, evidenceId: "E-105", confirmedBy: "worker" }),
    insulation_resistance: fv({ fieldId: "insulation_resistance", value: 42, unit: "MΩ", state: "confirmed", confidence: 0.93, evidenceId: "E-105" }),
    remaining_service_hours: fv({ fieldId: "remaining_service_hours", value: 20, unit: "h", state: "unverified", sourceKind: "calculated", confidence: null }),
    temperature_margin: fv({ fieldId: "temperature_margin", value: -2, unit: "°C", state: "unverified", sourceKind: "calculated", confidence: null }),
    worker_remarks: fv({ fieldId: "worker_remarks", evidenceId:"E-106", value: "Slight seep at the gland; bearing noise on DE side.", state: "confirmed", sourceKind: "reported", confidence: 0.9, confirmedBy: "worker" }),
  };

  return baseTask({
    id: "t3",
    code: "KA-1039",
    title: "Pump P-07 — condition inspection",
    site: "Plot 7, Bhosari MIDC",
    location: "Pune, Maharashtra",
    priority: "high",
    state: "Expert Review",
    currentStepId: "S8",
    assignee: "Sunita Devi",
    assigneeId: "W-1174",
    createdAt: iso(-200),
    updatedAt: iso(-140),
    dueAt: iso(-30),
    stepStatus: {
      S1: "completed",
      S2: "completed",
      S3: "completed",
      S4: "completed",
      S5: "completed",
      S6: "completed",
      S7: "completed",
      S8: "escalated",
    },
    fields,
    evidence,
    escalations: [
      {
        id: "ESC-001",
        reason: "Out-of-authority request: worker asked whether the unit is safe to keep running.",
        workerRequest: "Kya yeh pump chalu rakhna safe hai? Bearing noise aa rahi hai.",
        relatedEvidenceIds: ["E-103", "E-104", "E-105"],
        observedFacts: [
          "Motor temperature 92 °C — above the advisory 90 °C soft limit",
          "Vibration 9.1 mm/s with reported bearing noise on the drive end",
          "Minor gland seep visible in E-103",
          "Remaining service hours 20 h (interval 2000 h)",
        ],
        unresolvedIssues: [
          "Temperature margin is −2 °C: advisory limit already exceeded",
          "Bearing condition not measurable from the captured evidence",
        ],
        requiredQualification: "Mechanical maintenance engineer (rotating equipment)",
        createdAt: iso(-140),
        status: "open",
      },
    ],
    messages: [
      {
        id: "m101",
        role: "worker",
        kind: "transcript",
        text: "Kya yeh pump chalu rakhna safe hai?",
        at: iso(-142),
        lang: "hi-IN",
        simulated: true,
      },
      {
        id: "m102",
        role: "copilot",
        kind: "escalation",
        text: "A qualified professional must assess operational safety. I can document your observations and prepare the evidence for expert review — I cannot certify the equipment.",
        at: iso(-141),
      },
    ],
    audit: [
      audit("C-01", -180, "Sunita Devi", "worker", "Task opened", "Assigned → In Progress"),
      audit("C-02", -160, "vision-ocr", "system", "Field extracted", "motor_temperature=92 from E-104"),
      audit("C-03", -140, "copilot", "system", "Escalation raised", "ESC-001 → mechanical engineer"),
      audit("C-04", -140, "copilot", "system", "State change", "Dossier Preparation → Expert Review"),
    ],
  });
}

export function buildSeedTasks(): Task[] {
  if (typeof document === "undefined") return [];
  return [taskOne(), taskTwo(), taskThree()];
}
