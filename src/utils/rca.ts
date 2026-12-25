import {
  RCA_SCHEMA_VERSION,
  RCA_STORAGE_KEY,
  type IncidentRecord,
  type IncidentSeverity,
  type IncidentStatus,
  type RcaActionItem,
  type RcaActionStatus,
  type RcaConfidence,
  type RcaContributingFactor,
  type RcaFactorCategory,
  type RcaFiveWhysStep,
  type RcaGenerateRequest,
  type RcaGenerateResponse,
  type RcaReport,
  type RcaSource,
  type RcaStoreV1,
  type RcaTimelineEvent,
  type SanitizedIncidentPayload,
} from '../types/rca';
import type { TrustCategory } from '../types/compliance';
import { TRUST_CATEGORIES, isValidIsoDate } from './compliance';

export const INCIDENT_SEVERITIES: IncidentSeverity[] = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
export const INCIDENT_STATUSES: IncidentStatus[] = [
  'Open',
  'Investigating',
  'Contained',
  'Resolved',
  'Closed',
];
export const RCA_ACTION_STATUSES: RcaActionStatus[] = [
  'Open',
  'In Progress',
  'Blocked',
  'Verified',
];
export const RCA_FACTOR_CATEGORIES: RcaFactorCategory[] = [
  'Technical',
  'Process',
  'People',
  'Monitoring',
  'Third-Party',
  'Change Management',
];
export const RCA_TIMELINE_PHASES: RcaTimelineEvent['phase'][] = [
  'Detection',
  'Triage',
  'Containment',
  'Eradication',
  'Recovery',
  'Follow-up',
];
export const RCA_CONFIDENCE_LEVELS: RcaConfidence[] = ['Low', 'Medium', 'High'];

const INCIDENT_ID_REGEX = /^[A-Za-z0-9._-]{3,32}$/;
const CONTROL_ID_REGEX = /^[A-Za-z0-9._-]{2,20}$/;

const SECRET_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gi,
  /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, // JWT
  /\bAIza[0-9A-Za-z_-]{16,}\b/g, // Google API key
  /\bsk-[A-Za-z0-9_-]{16,}\b/g, // API secret key
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, // GitHub token
  /\bAKIA[0-9A-Z]{16}\b/g, // AWS access key ID
  /\b(?:xox[baprs]-[A-Za-z0-9-]{10,})\b/g, // Slack token
  /(?:api[_-]?key|secret|token|password|passwd|client[_-]?secret|access[_-]?key)\s*[:=]\s*["']?[^\s"',;]{4,}["']?/gi,
  /([?&](?:token|key|api_key|secret|sig|signature|auth)=)[^&\s"'<>]+/gi,
];

const PII_PATTERNS: RegExp[] = [
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, // email
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, // IPv4 address
  /\b(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, // phone number
];

function redactText(raw: string): {
  text: string;
  secretsRedacted: number;
  piiRedacted: number;
} {
  if (!raw) return { text: '', secretsRedacted: 0, piiRedacted: 0 };

  let text = raw;
  let secretsRedacted = 0;
  let piiRedacted = 0;

  for (const pattern of SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    text = text.replace(pattern, (match, prefix?: string) => {
      secretsRedacted += 1;
      if (typeof prefix === 'string' && prefix.startsWith('?') || (typeof prefix === 'string' && prefix.startsWith('&'))) {
        return `${prefix}[REDACTED_SECRET]`;
      }
      if (match.includes('=') || match.includes(':')) {
        const sepIdx = match.search(/[:=]/);
        if (sepIdx > 0 && !match.toLowerCase().startsWith('bearer ')) {
          return `${match.slice(0, sepIdx + 1)} [REDACTED_SECRET]`;
        }
      }
      return '[REDACTED_SECRET]';
    });
  }

  for (const pattern of PII_PATTERNS) {
    pattern.lastIndex = 0;
    text = text.replace(pattern, () => {
      piiRedacted += 1;
      return '[REDACTED_PII]';
    });
  }

  return {
    text: text.replace(/\s+/g, ' ').trim(),
    secretsRedacted,
    piiRedacted,
  };
}

/**
 * Strips secrets, tokens, private keys, raw payloads, and unnecessary PII
 * from incident data before running Demo Simulation or calling backend AI.
 */
export function sanitizeIncidentForRca(
  incident: IncidentRecord,
  options?: { maxNotesLength?: number }
): SanitizedIncidentPayload {
  const maxNotes = options?.maxNotesLength ?? 1200;
  const titleRes = redactText(incident.title.slice(0, 180));
  const summaryRes = redactText(incident.summary.slice(0, 800));
  const serviceRes = redactText(incident.affectedService.slice(0, 120));
  const notesRes = redactText((incident.rawNotes || '').slice(0, maxNotes));

  const safeControls = Array.from(
    new Set(
      (incident.linkedControlIds || [])
        .map((id) => id.trim())
        .filter((id) => CONTROL_ID_REGEX.test(id))
    )
  ).slice(0, 12);

  return {
    id: INCIDENT_ID_REGEX.test(incident.id.trim()) ? incident.id.trim() : 'INC-UNKNOWN',
    title: titleRes.text || 'Untitled Security Incident',
    summary: summaryRes.text || 'No summary provided.',
    severity: INCIDENT_SEVERITIES.includes(incident.severity) ? incident.severity : 'SEV-2',
    status: INCIDENT_STATUSES.includes(incident.status) ? incident.status : 'Open',
    category: TRUST_CATEGORIES.includes(incident.category) ? incident.category : 'Security',
    detectedAt: isValidIsoDate(incident.detectedAt)
      ? incident.detectedAt
      : new Date().toISOString().slice(0, 10),
    resolvedAt:
      incident.resolvedAt && isValidIsoDate(incident.resolvedAt) ? incident.resolvedAt : undefined,
    affectedService: serviceRes.text || 'Unassigned Service',
    linkedControlIds: safeControls,
    notesExcerpt: notesRes.text,
    redactionStats: {
      secretsRedacted:
        titleRes.secretsRedacted +
        summaryRes.secretsRedacted +
        serviceRes.secretsRedacted +
        notesRes.secretsRedacted,
      piiRedacted:
        titleRes.piiRedacted +
        summaryRes.piiRedacted +
        serviceRes.piiRedacted +
        notesRes.piiRedacted,
      rawPayloadDropped: Boolean(incident.rawPayload && incident.rawPayload.trim().length > 0),
    },
  };
}

function isNonEmptyStr(v: unknown, maxLen = 2000): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

function isInList<T extends string>(v: unknown, list: readonly T[]): v is T {
  return typeof v === 'string' && (list as readonly string[]).includes(v);
}

export function validateIncidentRecord(
  candidate: unknown
): { ok: true; incident: IncidentRecord } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'Incident record must be an object.' };
  }
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !INCIDENT_ID_REGEX.test(obj.id.trim())) {
    return { ok: false, error: 'Incident ID must be 3-32 safe characters.' };
  }
  if (!isNonEmptyStr(obj.title, 200)) {
    return { ok: false, error: 'Incident title is required.' };
  }
  if (!isNonEmptyStr(obj.summary, 1500)) {
    return { ok: false, error: 'Incident summary is required.' };
  }
  if (!isInList(obj.severity, INCIDENT_SEVERITIES)) {
    return { ok: false, error: 'Invalid incident severity.' };
  }
  if (!isInList(obj.status, INCIDENT_STATUSES)) {
    return { ok: false, error: 'Invalid incident status.' };
  }
  if (!isInList(obj.category, TRUST_CATEGORIES)) {
    return { ok: false, error: 'Invalid Trust Services category.' };
  }
  if (!isValidIsoDate(obj.detectedAt)) {
    return { ok: false, error: 'detectedAt must be a valid YYYY-MM-DD date.' };
  }
  if (obj.resolvedAt !== undefined && obj.resolvedAt !== '') {
    if (!isValidIsoDate(obj.resolvedAt)) {
      return { ok: false, error: 'resolvedAt must be a valid YYYY-MM-DD date.' };
    }
    if (obj.resolvedAt < obj.detectedAt) {
      return { ok: false, error: 'resolvedAt cannot precede detectedAt.' };
    }
  }
  if (!isNonEmptyStr(obj.owner, 120)) {
    return { ok: false, error: 'Incident owner is required.' };
  }
  if (!isNonEmptyStr(obj.affectedService, 140)) {
    return { ok: false, error: 'Affected service is required.' };
  }
  if (!Array.isArray(obj.linkedControlIds)) {
    return { ok: false, error: 'linkedControlIds must be an array.' };
  }
  const linkedControlIds = obj.linkedControlIds
    .filter((id): id is string => typeof id === 'string' && CONTROL_ID_REGEX.test(id.trim()))
    .map((id) => id.trim());

  return {
    ok: true,
    incident: {
      id: obj.id.trim(),
      title: obj.title.trim(),
      summary: obj.summary.trim(),
      severity: obj.severity,
      status: obj.status,
      category: obj.category as TrustCategory,
      detectedAt: obj.detectedAt,
      ...(typeof obj.resolvedAt === 'string' && obj.resolvedAt ? { resolvedAt: obj.resolvedAt } : {}),
      owner: obj.owner.trim(),
      affectedService: obj.affectedService.trim(),
      linkedControlIds: Array.from(new Set(linkedControlIds)),
      rawNotes: typeof obj.rawNotes === 'string' ? obj.rawNotes.slice(0, 3000) : '',
      // Never persist rawPayload into storage
    },
  };
}

export function validateRcaReport(
  candidate: unknown
): { ok: true; report: RcaReport } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'RCA report must be an object.' };
  }
  const r = candidate as Record<string, unknown>;
  if (r.schemaVersion !== RCA_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported RCA schemaVersion (expected ${RCA_SCHEMA_VERSION}).` };
  }
  if (!isNonEmptyStr(r.id, 64)) return { ok: false, error: 'RCA report id is invalid.' };
  if (typeof r.incidentId !== 'string' || !INCIDENT_ID_REGEX.test(r.incidentId.trim())) {
    return { ok: false, error: 'RCA incidentId is invalid.' };
  }
  if (!isNonEmptyStr(r.summary, 1500)) return { ok: false, error: 'RCA summary is required.' };
  if (!isNonEmptyStr(r.primaryHypothesis, 1000)) {
    return { ok: false, error: 'RCA primaryHypothesis is required.' };
  }
  if (!isInList(r.confidence, RCA_CONFIDENCE_LEVELS)) {
    return { ok: false, error: 'RCA confidence must be Low, Medium, or High.' };
  }
  if (r.source !== 'Live Gemini' && r.source !== 'Demo Simulation') {
    return { ok: false, error: 'RCA source must be Live Gemini or Demo Simulation.' };
  }
  if (!Array.isArray(r.timeline)) return { ok: false, error: 'RCA timeline must be an array.' };
  const timeline: RcaTimelineEvent[] = [];
  for (let i = 0; i < r.timeline.length; i++) {
    const t = r.timeline[i] as Record<string, unknown>;
    if (!t || typeof t !== 'object') return { ok: false, error: `timeline[${i}] is invalid.` };
    if (!isNonEmptyStr(t.timestamp, 80) || !isNonEmptyStr(t.event, 500)) {
      return { ok: false, error: `timeline[${i}] requires timestamp and event.` };
    }
    if (!isInList(t.phase, RCA_TIMELINE_PHASES)) {
      return { ok: false, error: `timeline[${i}].phase is invalid.` };
    }
    timeline.push({
      id: isNonEmptyStr(t.id, 64) ? t.id.trim() : `EVT-${i + 1}`,
      timestamp: t.timestamp.trim(),
      phase: t.phase,
      event: t.event.trim(),
      evidenceRef: typeof t.evidenceRef === 'string' && t.evidenceRef.trim() ? t.evidenceRef.trim().slice(0, 120) : undefined,
    });
  }

  if (!Array.isArray(r.fiveWhys) || r.fiveWhys.length === 0) {
    return { ok: false, error: 'RCA fiveWhys must be a non-empty array.' };
  }
  const fiveWhys: RcaFiveWhysStep[] = [];
  for (let i = 0; i < r.fiveWhys.length; i++) {
    const w = r.fiveWhys[i] as Record<string, unknown>;
    if (!w || typeof w !== 'object') return { ok: false, error: `fiveWhys[${i}] is invalid.` };
    if (
      typeof w.step !== 'number' ||
      !Number.isInteger(w.step) ||
      w.step < 1 ||
      w.step > 10 ||
      !isNonEmptyStr(w.question, 400) ||
      !isNonEmptyStr(w.answer, 600)
    ) {
      return { ok: false, error: `fiveWhys[${i}] has invalid step, question, or answer.` };
    }
    fiveWhys.push({
      step: w.step,
      question: w.question.trim(),
      answer: w.answer.trim(),
      evidenceBasis: typeof w.evidenceBasis === 'string' ? w.evidenceBasis.trim().slice(0, 300) : 'Metadata review',
    });
  }

  if (!Array.isArray(r.contributingFactors)) {
    return { ok: false, error: 'RCA contributingFactors must be an array.' };
  }
  const contributingFactors: RcaContributingFactor[] = [];
  for (let i = 0; i < r.contributingFactors.length; i++) {
    const f = r.contributingFactors[i] as Record<string, unknown>;
    if (!f || typeof f !== 'object') {
      return { ok: false, error: `contributingFactors[${i}] is invalid.` };
    }
    if (!isInList(f.category, RCA_FACTOR_CATEGORIES) || !isNonEmptyStr(f.factor, 400)) {
      return { ok: false, error: `contributingFactors[${i}] has invalid category or factor.` };
    }
    const impact = isInList(f.impact, ['Primary', 'Secondary', 'Latent'] as const)
      ? f.impact
      : 'Secondary';
    contributingFactors.push({
      id: isNonEmptyStr(f.id, 64) ? f.id.trim() : `CF-${i + 1}`,
      category: f.category,
      factor: f.factor.trim(),
      impact,
      linkedControlId:
        typeof f.linkedControlId === 'string' && CONTROL_ID_REGEX.test(f.linkedControlId.trim())
          ? f.linkedControlId.trim()
          : undefined,
    });
  }

  if (!Array.isArray(r.actionItems)) {
    return { ok: false, error: 'RCA actionItems must be an array.' };
  }
  const actionItems: RcaActionItem[] = [];
  for (let i = 0; i < r.actionItems.length; i++) {
    const a = r.actionItems[i] as Record<string, unknown>;
    if (!a || typeof a !== 'object') return { ok: false, error: `actionItems[${i}] is invalid.` };
    if (
      !isNonEmptyStr(a.title, 240) ||
      !isNonEmptyStr(a.owner, 120) ||
      !isValidIsoDate(a.dueDate) ||
      !isInList(a.status, RCA_ACTION_STATUSES) ||
      !isNonEmptyStr(a.verificationCriteria, 400)
    ) {
      return { ok: false, error: `actionItems[${i}] has invalid required fields.` };
    }
    actionItems.push({
      id: isNonEmptyStr(a.id, 64) ? a.id.trim() : `ACT-${i + 1}`,
      title: a.title.trim(),
      owner: a.owner.trim(),
      dueDate: a.dueDate,
      status: a.status,
      verificationCriteria: a.verificationCriteria.trim(),
      linkedControlId:
        typeof a.linkedControlId === 'string' && CONTROL_ID_REGEX.test(a.linkedControlId.trim())
          ? a.linkedControlId.trim()
          : undefined,
    });
  }

  const redRaw = (r.redactionSummary && typeof r.redactionSummary === 'object'
    ? r.redactionSummary
    : {}) as Record<string, unknown>;

  return {
    ok: true,
    report: {
      schemaVersion: RCA_SCHEMA_VERSION,
      id: r.id.trim(),
      incidentId: r.incidentId.trim(),
      summary: r.summary.trim(),
      primaryHypothesis: r.primaryHypothesis.trim(),
      secondaryHypotheses: Array.isArray(r.secondaryHypotheses)
        ? r.secondaryHypotheses
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 400))
            .slice(0, 5)
        : [],
      confidence: r.confidence,
      soc2Criteria: Array.isArray(r.soc2Criteria)
        ? Array.from(
            new Set(
              r.soc2Criteria
                .filter((s): s is string => typeof s === 'string' && CONTROL_ID_REGEX.test(s.trim()))
                .map((s) => s.trim())
            )
          ).slice(0, 12)
        : [],
      timeline,
      fiveWhys,
      contributingFactors,
      actionItems,
      limitations: Array.isArray(r.limitations)
        ? r.limitations
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 300))
            .slice(0, 6)
        : [],
      source: r.source as RcaSource,
      model: isNonEmptyStr(r.model, 100) ? r.model.trim() : 'Unknown',
      generatedAt: isNonEmptyStr(r.generatedAt, 80) ? r.generatedAt : new Date().toISOString(),
      updatedAt: isNonEmptyStr(r.updatedAt, 80) ? r.updatedAt : new Date().toISOString(),
      redactionSummary: {
        secretsRedacted:
          typeof redRaw.secretsRedacted === 'number' && Number.isFinite(redRaw.secretsRedacted)
            ? Math.max(0, Math.round(redRaw.secretsRedacted))
            : 0,
        piiRedacted:
          typeof redRaw.piiRedacted === 'number' && Number.isFinite(redRaw.piiRedacted)
            ? Math.max(0, Math.round(redRaw.piiRedacted))
            : 0,
        rawPayloadDropped: Boolean(redRaw.rawPayloadDropped),
      },
    },
  };
}

export function validateRcaGenerateRequest(
  candidate: unknown
): { ok: true; request: RcaGenerateRequest } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const body = candidate as Record<string, unknown>;
  const inc = body.incident as Record<string, unknown> | undefined;
  if (!inc || typeof inc !== 'object' || Array.isArray(inc)) {
    return { ok: false, error: 'Sanitized incident object is required.' };
  }
  // Reject any accidental rawPayload passed to backend
  if ('rawPayload' in inc && inc.rawPayload) {
    return { ok: false, error: 'rawPayload must be stripped on the client before submitting.' };
  }
  if (typeof inc.id !== 'string' || !INCIDENT_ID_REGEX.test(inc.id.trim())) {
    return { ok: false, error: 'incident.id is invalid.' };
  }
  if (!isNonEmptyStr(inc.title, 200) || !isNonEmptyStr(inc.summary, 1000)) {
    return { ok: false, error: 'incident.title and incident.summary are required.' };
  }
  if (!isInList(inc.severity, INCIDENT_SEVERITIES)) {
    return { ok: false, error: 'incident.severity is invalid.' };
  }
  if (!isInList(inc.status, INCIDENT_STATUSES)) {
    return { ok: false, error: 'incident.status is invalid.' };
  }
  if (!isInList(inc.category, TRUST_CATEGORIES)) {
    return { ok: false, error: 'incident.category is invalid.' };
  }
  if (!isValidIsoDate(inc.detectedAt)) {
    return { ok: false, error: 'incident.detectedAt must be a valid YYYY-MM-DD date.' };
  }
  if (inc.resolvedAt !== undefined && inc.resolvedAt !== '' && !isValidIsoDate(inc.resolvedAt)) {
    return { ok: false, error: 'incident.resolvedAt must be a valid YYYY-MM-DD date.' };
  }

  const redRaw = (inc.redactionStats && typeof inc.redactionStats === 'object'
    ? inc.redactionStats
    : {}) as Record<string, unknown>;

  const sanitized: SanitizedIncidentPayload = {
    id: inc.id.trim(),
    title: inc.title.trim(),
    summary: inc.summary.trim(),
    severity: inc.severity,
    status: inc.status,
    category: inc.category as TrustCategory,
    detectedAt: inc.detectedAt,
    ...(typeof inc.resolvedAt === 'string' && inc.resolvedAt ? { resolvedAt: inc.resolvedAt } : {}),
    affectedService: isNonEmptyStr(inc.affectedService, 140)
      ? inc.affectedService.trim()
      : 'Unassigned Service',
    linkedControlIds: Array.isArray(inc.linkedControlIds)
      ? Array.from(
          new Set(
            inc.linkedControlIds
              .filter((c): c is string => typeof c === 'string' && CONTROL_ID_REGEX.test(c.trim()))
              .map((c) => c.trim())
          )
        ).slice(0, 12)
      : [],
    notesExcerpt: typeof inc.notesExcerpt === 'string' ? inc.notesExcerpt.slice(0, 1200) : '',
    redactionStats: {
      secretsRedacted:
        typeof redRaw.secretsRedacted === 'number' && Number.isFinite(redRaw.secretsRedacted)
          ? Math.max(0, Math.round(redRaw.secretsRedacted))
          : 0,
      piiRedacted:
        typeof redRaw.piiRedacted === 'number' && Number.isFinite(redRaw.piiRedacted)
          ? Math.max(0, Math.round(redRaw.piiRedacted))
          : 0,
      rawPayloadDropped: Boolean(redRaw.rawPayloadDropped),
    },
  };

  const controlContext = Array.isArray(body.controlContext)
    ? body.controlContext
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .slice(0, 12)
        .filter((c) => typeof c.id === 'string' && CONTROL_ID_REGEX.test(c.id.trim()))
        .map((c) => ({
          id: String(c.id).trim(),
          category: isInList(c.category, TRUST_CATEGORIES) ? c.category : ('Security' as TrustCategory),
          implementationStatus: typeof c.implementationStatus === 'string' ? c.implementationStatus.slice(0, 40) : 'Unknown',
          evidenceStatus: typeof c.evidenceStatus === 'string' ? c.evidenceStatus.slice(0, 40) : 'Unknown',
        }))
    : undefined;

  const orgRaw = body.organizationContext as Record<string, unknown> | undefined;
  const organizationContext: RcaGenerateRequest['organizationContext'] =
    orgRaw && (orgRaw.framework === 'SOC 2 Type I' || orgRaw.framework === 'SOC 2 Type II')
      ? {
          framework: orgRaw.framework,
          cloudEnvironment:
            typeof orgRaw.cloudEnvironment === 'string'
              ? orgRaw.cloudEnvironment.slice(0, 160)
              : 'Cloud Infrastructure',
        }
      : undefined;

  return { ok: true, request: { incident: sanitized, controlContext, organizationContext } };
}

export function validateRcaGenerateResponse(
  candidate: unknown
): { ok: true; response: RcaGenerateResponse } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'RCA response must be an object.' };
  }
  const obj = candidate as Record<string, unknown>;
  const reportRes = validateRcaReport(obj.report);
  if (!reportRes.ok) return { ok: false, error: reportRes.error };
  if (!isNonEmptyStr(obj.markdown, 30000)) {
    return { ok: false, error: 'RCA response markdown is missing or invalid.' };
  }
  if (obj.source !== 'Live Gemini' && obj.source !== 'Demo Simulation') {
    return { ok: false, error: 'RCA response source is invalid.' };
  }
  return {
    ok: true,
    response: {
      report: reportRes.report,
      markdown: obj.markdown,
      source: obj.source,
      model: isNonEmptyStr(obj.model, 100) ? obj.model.trim() : reportRes.report.model,
    },
  };
}

export function validateRcaStore(
  candidate: unknown
): { ok: true; store: RcaStoreV1 } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'RCA store must be an object.' };
  }
  const obj = candidate as Record<string, unknown>;
  if (obj.schemaVersion !== RCA_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported RCA store schemaVersion.` };
  }
  if (!Array.isArray(obj.incidents)) {
    return { ok: false, error: 'RCA store incidents must be an array.' };
  }
  const incidents: IncidentRecord[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < obj.incidents.length; i++) {
    const res = validateIncidentRecord(obj.incidents[i]);
    if (!res.ok) return { ok: false, error: `incidents[${i}]: ${res.error}` };
    const key = res.incident.id.toUpperCase();
    if (seenIds.has(key)) return { ok: false, error: `Duplicate Incident ID: ${res.incident.id}` };
    seenIds.add(key);
    incidents.push(res.incident);
  }

  const reports: Record<string, RcaReport> = {};
  if (obj.reports && typeof obj.reports === 'object' && !Array.isArray(obj.reports)) {
    for (const [key, value] of Object.entries(obj.reports as Record<string, unknown>)) {
      const res = validateRcaReport(value);
      if (res.ok && seenIds.has(res.report.incidentId.toUpperCase())) {
        reports[key] = res.report;
      }
    }
  }

  return {
    ok: true,
    store: {
      schemaVersion: RCA_SCHEMA_VERSION,
      incidents,
      reports,
    },
  };
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function loadRcaStore(
  fallbackStore: RcaStoreV1,
  storage: StorageLike | null = typeof localStorage !== 'undefined' ? localStorage : null
): { store: RcaStoreV1; recoveredFromFallback: boolean; warning?: string } {
  if (!storage) {
    return { store: fallbackStore, recoveredFromFallback: true };
  }
  try {
    const raw = storage.getItem(RCA_STORAGE_KEY);
    if (!raw) return { store: fallbackStore, recoveredFromFallback: false };
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateRcaStore(parsed);
    if (validated.ok) {
      return { store: validated.store, recoveredFromFallback: false };
    }
    return {
      store: fallbackStore,
      recoveredFromFallback: true,
      warning: `Reset invalid RCA store (${validated.error}).`,
    };
  } catch {
    return {
      store: fallbackStore,
      recoveredFromFallback: true,
      warning: 'Recovered RCA workspace from unreadable browser storage.',
    };
  }
}

export function saveRcaStore(
  store: RcaStoreV1,
  storage: StorageLike | null = typeof localStorage !== 'undefined' ? localStorage : null
): { ok: boolean; error?: string } {
  if (!storage) {
    return { ok: false, error: 'Browser storage is unavailable.' };
  }
  try {
    const serialized = JSON.stringify(store);
    if (serialized.length > 2_000_000) {
      return { ok: false, error: 'RCA workspace exceeds safe local storage limit (2 MB).' };
    }
    storage.setItem(RCA_STORAGE_KEY, serialized);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Unable to save RCA changes (browser storage quota exceeded or blocked).',
    };
  }
}

export function formatRcaMarkdown(report: RcaReport, incident: Pick<IncidentRecord, 'id' | 'title' | 'severity' | 'status' | 'category' | 'detectedAt' | 'affectedService'>): string {
  const modeNote =
    report.source === 'Live Gemini'
      ? `Live Gemini (${report.model})`
      : 'Demo Simulation (Local metadata analysis)';

  const timelineLines =
    report.timeline.length > 0
      ? report.timeline.map(
          (e) =>
            `- **${e.timestamp} [${e.phase}]** ${e.event}${e.evidenceRef ? ` _(Ref: ${e.evidenceRef})_` : ''}`
        )
      : ['- No timeline events recorded yet.'];

  const whysLines = report.fiveWhys.map(
    (w) => `${w.step}. **Why:** ${w.question}\n   - **Finding:** ${w.answer} _(Basis: ${w.evidenceBasis})_`
  );

  const factorLines =
    report.contributingFactors.length > 0
      ? report.contributingFactors.map(
          (f) =>
            `- **[${f.impact}] ${f.category}:** ${f.factor}${f.linkedControlId ? ` _(${f.linkedControlId})_` : ''}`
        )
      : ['- None recorded.'];

  const actionLines =
    report.actionItems.length > 0
      ? report.actionItems.map(
          (a) =>
            `- **[${a.status}]** ${a.title} — Owner: ${a.owner}, Due: ${a.dueDate}${
              a.linkedControlId ? ` (${a.linkedControlId})` : ''
            }\n  - Verification: ${a.verificationCriteria}`
        )
      : ['- No corrective action items assigned yet.'];

  const secondaryLines =
    report.secondaryHypotheses.length > 0
      ? report.secondaryHypotheses.map((h) => `- ${h}`)
      : ['- None noted.'];

  const limitationLines =
    report.limitations.length > 0
      ? report.limitations.map((l) => `- ${l}`)
      : ['- Requires human incident commander sign-off before audit sharing.'];

  return [
    `# Root Cause Analysis — ${incident.id}: ${incident.title}`,
    '',
    `- **Schema Version:** v${report.schemaVersion}`,
    `- **Mode / Model:** ${modeNote}`,
    `- **Severity / Status:** ${incident.severity} · ${incident.status}`,
    `- **Category / Service:** ${incident.category} · ${incident.affectedService}`,
    `- **Detected:** ${incident.detectedAt}`,
    `- **Confidence:** ${report.confidence}`,
    `- **SOC 2 Criteria:** ${report.soc2Criteria.join(', ') || 'Pending mapping'}`,
    `- **Generated:** ${report.generatedAt}`,
    `- **Sanitization:** ${report.redactionSummary.secretsRedacted} secret(s) redacted, ${report.redactionSummary.piiRedacted} PII item(s) redacted, raw payload dropped: ${report.redactionSummary.rawPayloadDropped ? 'Yes' : 'No'}`,
    '',
    '## Executive Summary',
    report.summary,
    '',
    '## Primary Root Cause Hypothesis',
    report.primaryHypothesis,
    '',
    '### Secondary Hypotheses',
    ...secondaryLines,
    '',
    '## Evidence Timeline',
    ...timelineLines,
    '',
    '## 5 Whys Analysis',
    ...whysLines,
    '',
    '## Contributing Factors',
    ...factorLines,
    '',
    '## Corrective Action Items',
    ...actionLines,
    '',
    '## Limitations & Review Disclaimer',
    ...limitationLines,
    '',
    '> *Draft planning analysis only. This report does not constitute official SOC 2 certification, legal advice, or independent audit assurance.*',
  ].join('\n');
}
