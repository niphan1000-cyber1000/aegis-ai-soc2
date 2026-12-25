import type { TrustCategory } from './compliance';

export const RCA_SCHEMA_VERSION = 1 as const;
export const RCA_STORAGE_KEY = 'aegis_ai_rca_store_v1';

export type IncidentSeverity = 'SEV-1' | 'SEV-2' | 'SEV-3' | 'SEV-4';
export type IncidentStatus = 'Open' | 'Investigating' | 'Contained' | 'Resolved' | 'Closed';
export type RcaSource = 'Live Gemini' | 'Demo Simulation';
export type RcaConfidence = 'Low' | 'Medium' | 'High';
export type RcaActionStatus = 'Open' | 'In Progress' | 'Blocked' | 'Verified';
export type RcaFactorCategory =
  | 'Technical'
  | 'Process'
  | 'People'
  | 'Monitoring'
  | 'Third-Party'
  | 'Change Management';

export interface IncidentRecord {
  id: string;
  title: string;
  summary: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  category: TrustCategory;
  detectedAt: string; // YYYY-MM-DD
  resolvedAt?: string; // YYYY-MM-DD
  owner: string;
  affectedService: string;
  linkedControlIds: string[];
  rawNotes?: string; // Optional user-pasted notes; sanitized before AI/demo processing
  rawPayload?: string; // Never persisted or sent to AI/demo analysis
}

export interface SanitizedIncidentPayload {
  id: string;
  title: string;
  summary: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  category: TrustCategory;
  detectedAt: string;
  resolvedAt?: string;
  affectedService: string;
  linkedControlIds: string[];
  notesExcerpt: string;
  redactionStats: {
    secretsRedacted: number;
    piiRedacted: number;
    rawPayloadDropped: boolean;
  };
}

export interface RcaTimelineEvent {
  id: string;
  timestamp: string; // ISO date/datetime or UTC label
  phase: 'Detection' | 'Triage' | 'Containment' | 'Eradication' | 'Recovery' | 'Follow-up';
  event: string;
  evidenceRef?: string;
}

export interface RcaFiveWhysStep {
  step: number; // 1..5
  question: string;
  answer: string;
  evidenceBasis: string;
}

export interface RcaContributingFactor {
  id: string;
  category: RcaFactorCategory;
  factor: string;
  impact: 'Primary' | 'Secondary' | 'Latent';
  linkedControlId?: string;
}

export interface RcaActionItem {
  id: string;
  title: string;
  owner: string;
  dueDate: string; // YYYY-MM-DD
  status: RcaActionStatus;
  verificationCriteria: string;
  linkedControlId?: string;
}

export interface RcaReport {
  schemaVersion: typeof RCA_SCHEMA_VERSION;
  id: string;
  incidentId: string;
  summary: string;
  primaryHypothesis: string;
  secondaryHypotheses: string[];
  confidence: RcaConfidence;
  soc2Criteria: string[];
  timeline: RcaTimelineEvent[];
  fiveWhys: RcaFiveWhysStep[];
  contributingFactors: RcaContributingFactor[];
  actionItems: RcaActionItem[];
  limitations: string[];
  source: RcaSource;
  model: string;
  generatedAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  redactionSummary: {
    secretsRedacted: number;
    piiRedacted: number;
    rawPayloadDropped: boolean;
  };
}

export interface RcaStoreV1 {
  schemaVersion: typeof RCA_SCHEMA_VERSION;
  incidents: IncidentRecord[];
  reports: Record<string, RcaReport>; // keyed by incidentId
}

export interface RcaGenerateRequest {
  incident: SanitizedIncidentPayload;
  controlContext?: Array<{
    id: string;
    category: TrustCategory;
    implementationStatus: string;
    evidenceStatus: string;
  }>;
  organizationContext?: {
    framework: 'SOC 2 Type I' | 'SOC 2 Type II';
    cloudEnvironment: string;
  };
}

export interface RcaGenerateResponse {
  report: RcaReport;
  markdown: string;
  source: RcaSource;
  model: string;
}
