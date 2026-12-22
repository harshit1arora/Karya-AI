// ---------------------------------------------------------------------------
// KAARYA AI — domain types
// Everything the copilot records is evidence-linked. Nothing is invented.
// ---------------------------------------------------------------------------

export type Role = "worker" | "reviewer" | "evaluator";

export type LangCode =
  | "en-IN"
  | "hi-IN"
  | "ta-IN"
  | "te-IN"
  | "bn-IN"
  | "mr-IN"
  | "gu-IN"
  | "kn-IN"
  | "ml-IN"
  | "pa-IN";

export type EvidenceType = "photo" | "audio" | "document" | "form" | "note";

export type QualityStatus =
  | "good"
  | "blurred"
  | "dark"
  | "glare"
  | "unreadable"
  | "unchecked";

export type FieldState =
  | "confirmed"
  | "ai-extracted"
  | "unverified"
  | "missing"
  | "unreadable"
  | "contradictory"
  | "not-applicable";

export type SourceKind = "measured" | "reported" | "calculated" | "suggested";

export type ServiceTag =
  | "local-stt"
  | "sarvam-stt"
  | "sarvam-tts"
  | "vision-ocr"
  | "deterministic"
  | "simulated"
  | "worker-entry";

export interface ExtractedValue {
  fieldId: string;
  value: string | number;
  unit?: string;
  confidence: number | null;
  matchedText: string;
  rule: string;
}

export interface Evidence {
  photoReview?: import("./photo-review").PhotoReview;
  id: string;
  type: EvidenceType;
  label: string;
  stepId: string;
  capturedAt: string;
  dataUrl?: string;
  blobKey?: string;
  mime?: string;
  bytes?: number;
  quality: QualityStatus;
  qualityMetrics?: QualityMetrics;
  service: ServiceTag;
  version: number;
  supersedes?: string;
  supersededBy?: string;
  extracted?: ExtractedValue[];
  transcript?: string;
  transcriptLang?: string;
  notes?: string;
  simulated?: boolean;
  /** How a synthetic demo photo was generated, so it can be re-rendered on retake. */
  synth?: { kind: string; defect: string; reading?: number };
}

export interface QualityMetrics {
  sharpness: number; // Laplacian variance (higher = sharper)
  luminance: number; // 0-255 mean
  contrast: number; // std-dev of luminance
  verdict: QualityStatus;
  reason: string;
}

export interface FieldValue {
  fieldId: string;
  value: string | number | null;
  unit?: string;
  evidenceId?: string;
  sourceKind: SourceKind;
  confidence: number | null;
  state: FieldState;
  confirmedBy?: Role;
  confirmedAt?: string;
  transcript?: string;
  span?: [number, number];
  alternates?: Array<{ value: string | number; evidenceId: string; unit?: string }>;
  note?: string;
}

export type WorkflowState =
  | "Assigned"
  | "In Progress"
  | "Evidence Collection"
  | "Validation"
  | "Resolution"
  | "Dossier Preparation"
  | "Expert Review"
  | "Reviewed";

export const WORKFLOW_ORDER: WorkflowState[] = [
  "Assigned",
  "In Progress",
  "Evidence Collection",
  "Validation",
  "Resolution",
  "Dossier Preparation",
  "Expert Review",
  "Reviewed",
];

export type StepStatus =
  | "not-started"
  | "in-progress"
  | "evidence-required"
  | "needs-confirmation"
  | "validation-failed"
  | "completed"
  | "escalated";

export type RuleKind =
  | "mandatory"
  | "evidence"
  | "datatype"
  | "unit"
  | "range"
  | "calculation"
  | "contradiction"
  | "dependency"
  | "authority";

export type RuleResult = "pass" | "fail" | "warn" | "not-applicable";

export interface RuleOutcome {
  ruleId: string;
  kind: RuleKind;
  description: string;
  result: RuleResult;
  inputs: string;
  evidenceIds: string[];
  reason: string;
  resolution: string;
  deterministic: true;
  stepId?: string;
}

export interface Conflict {
  id: string;
  fieldId: string;
  values: Array<{ value: string | number; evidenceId: string; unit?: string }>;
  detectedAt: string;
  resolved: boolean;
  resolution?: string;
  resolvedBy?: Role;
  resolutionEvidenceId?: string;
}

export interface Escalation {
  id: string;
  reason: string;
  workerRequest: string;
  relatedEvidenceIds: string[];
  observedFacts: string[];
  unresolvedIssues: string[];
  requiredQualification: string;
  createdAt: string;
  status: "open" | "under-review" | "answered" | "returned";
  reviewerRemarks?: string;
  reviewerConclusion?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ChatMessage {
  id: string;
  role: "copilot" | "worker" | "system" | "reviewer";
  text: string;
  lang?: string;
  at: string;
  stepId?: string;
  evidenceId?: string;
  simulated?: boolean;
  kind?: "prompt" | "transcript" | "confirmation" | "warning" | "escalation" | "info";
  meta?: {
    extracted?: ExtractedValue[];
    confidence?: number | null;
    latencyMs?: number;
    service?: ServiceTag;
    audioUrl?: string;
  };
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  role: Role | "system";
  action: string;
  from?: string;
  to?: string;
  evidenceId?: string;
  ruleId?: string;
  modelVersion?: string;
  humanConfirmation?: boolean;
  detail?: string;
}

export interface Dossier {
  id: string;
  taskId: string;
  status: "Draft" | "Incomplete" | "Ready for Review" | "Under Review" | "Reviewed";
  generatedAt: string;
  version: string;
}

export interface Task {
  id: string;
  code: string;
  title: string;
  packId: string;
  packVersion: string;
  site: string;
  location: string;
  priority: "low" | "normal" | "high";
  state: WorkflowState;
  assignee: string;
  assigneeId: string;
  createdAt: string;
  updatedAt: string;
  dueAt: string;
  stepStatus: Record<string, StepStatus>;
  currentStepId: string;
  fields: Record<string, FieldValue>;
  evidence: Evidence[];
  conflicts: Conflict[];
  escalations: Escalation[];
  messages: ChatMessage[];
  audit: AuditEvent[];
  sharedVersion?:string;
  changeRequest?: {note:string;stepId:string};
  reviewer: {
    name?: string;
    qualification?: string;
    remarks?: string;
    conclusion?: string;
    signedAt?: string;
  };
  organizerResults?: ReturnType<typeof import("./organizer").inspect>;
  offlinePending?: number;
  synthetic: boolean;
}

// ------------------------------ task pack ---------------------------------

export interface FieldSpec {
  id: string;
  label: string;
  labelHi: string;
  type: "number" | "text" | "enum" | "boolean";
  unit?: string;
  required: boolean;
  stepId: string;
  sourceKind: SourceKind;
  range?: { min: number; max: number; softMax?: number };
  enumOptions?: string[];
  formula?: { expression: string; inputs: string[]; description: string };
  authoritySensitive?: boolean;
  help?: string;
}

export interface StepSpec {
  id: string;
  order: number;
  title: string;
  titleHi: string;
  instruction: string;
  instructionHi: string;
  fieldIds: string[];
  evidenceRequired: Array<{ type: EvidenceType; label: string; min: number }>;
  dependsOn: string[];
  mandatory: boolean;
}

export interface TaskPack {
  id: string;
  version: string;
  title: string;
  subtitle: string;
  organizer: string;
  taskType: string;
  synthetic: boolean;
  steps: StepSpec[];
  fields: FieldSpec[];
  authorityBoundaries: string[];
  escalationTriggers: string[];
  calculations: Array<{ id: string; label: string; expression: string; inputs: string[]; description: string }>;
}

export interface VoiceSettings {
  lang: LangCode;
  voiceFirst: boolean;
  largeText: boolean;
  highContrast: boolean;
  spokenInstructions: boolean;
  reducedMotion: boolean;
  lowBandwidth: boolean;
}
