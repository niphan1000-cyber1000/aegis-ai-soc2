export type TrustCategory =
  | 'Security'
  | 'Availability'
  | 'Processing Integrity'
  | 'Confidentiality'
  | 'Privacy';

export type ControlPriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type ImplementationStatus =
  | 'Implemented'
  | 'In Progress'
  | 'Not Started'
  | 'Needs Review';

export type EvidenceStatus =
  | 'Verified'
  | 'Pending Review'
  | 'Expiring Soon'
  | 'Expired'
  | 'Missing';

export type EvidenceReviewStatus = 'Approved' | 'Pending Review' | 'Rejected' | 'Expired';

export type RiskStatus = 'Open' | 'Mitigating' | 'Accepted' | 'Closed';

export type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Blocked';

export type GapSeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export type PolicyKey =
  | 'information-security'
  | 'access-control'
  | 'incident-response'
  | 'change-management'
  | 'vendor-management'
  | 'backup-dr';

export type ThemeMode = 'dark' | 'light';

export interface Control {
  id: string;
  name: string;
  category: TrustCategory;
  description: string;
  owner: string;
  priority: ControlPriority;
  implementationStatus: ImplementationStatus;
  evidenceStatus: EvidenceStatus;
  lastReviewed: string; // YYYY-MM-DD
  criteriaRef: string; // e.g., CC6.1
}

export interface EvidenceItem {
  id: string;
  title: string;
  owner: string;
  linkedControlIds: string[];
  collectionDate: string; // YYYY-MM-DD
  expirationDate: string; // YYYY-MM-DD
  reviewStatus: EvidenceReviewStatus;
  fileName: string;
  fileType: string;
  fileSizeKb: number;
  notes: string;
}

export interface RiskItem {
  id: string;
  title: string;
  description: string;
  category: TrustCategory;
  likelihood: 1 | 2 | 3 | 4 | 5;
  impact: 1 | 2 | 3 | 4 | 5;
  owner: string;
  mitigationPlan: string;
  dueDate: string; // YYYY-MM-DD
  status: RiskStatus;
  linkedControlId?: string;
}

export interface AuditTask {
  id: string;
  title: string;
  phase: 'Scoping & Baseline' | 'Control Remediation' | 'Evidence Collection' | 'Readiness Review' | 'Fieldwork';
  owner: string;
  dueDate: string; // YYYY-MM-DD
  status: TaskStatus;
  description: string;
}

export interface GapFinding {
  id: string;
  title: string;
  severity: GapSeverity;
  category: TrustCategory;
  linkedControlId?: string;
  issueSummary: string;
  potentialRisk: string;
  remediationSteps: string[];
  suggestedOwner: string;
  targetDays: number;
  status: 'Draft' | 'Approved as Risk' | 'Task Created' | 'Dismissed';
  source: 'Live Gemini' | 'Demo Simulation';
  createdAt: string;
}

export interface PolicyDraft {
  key: PolicyKey;
  title: string;
  version: string;
  owner: string;
  status: 'Draft' | 'In Review' | 'Approved';
  lastUpdated: string;
  content: string;
  source: 'Template' | 'Live Gemini' | 'Demo Simulation';
}

export interface ActivityEvent {
  id: string;
  timestamp: string; // ISO string
  actor: string;
  action: string;
  target: string;
  area: 'Controls' | 'Evidence' | 'Risks' | 'Policies' | 'Timeline' | 'AI Analysis' | 'Settings';
}

export interface OrgProfile {
  name: string;
  industry: string;
  cloudEnvironment: string;
  framework: 'SOC 2 Type I' | 'SOC 2 Type II';
  securityLead: string;
  auditTargetDate: string; // YYYY-MM-DD
  applicableCategories: TrustCategory[];
  observationWindowMonths: number;
}

export interface ReadinessPoint {
  month: string;
  score: number;
  evidenceCoverage: number;
  periodKey?: string; // YYYY-MM for deduplicating real monthly snapshots
  recordedAt?: string; // ISO timestamp for saved snapshot
}

export interface AppState {
  profile: OrgProfile;
  theme: ThemeMode;
  controls: Control[];
  evidence: EvidenceItem[];
  risks: RiskItem[];
  tasks: AuditTask[];
  gaps: GapFinding[];
  policies: Record<PolicyKey, PolicyDraft>;
  activity: ActivityEvent[];
  readinessHistory: ReadinessPoint[];
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  source?: 'Live Gemini' | 'Demo Simulation';
}

export interface AiBackendStatus {
  available: boolean;
  configured: boolean;
  authRequired?: boolean;
  mode: 'live' | 'demo';
  model: string;
  message: string;
}
