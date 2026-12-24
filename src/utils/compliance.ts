import type {
  AppState,
  AuditTask,
  Control,
  ControlPriority,
  EvidenceItem,
  EvidenceReviewStatus,
  EvidenceStatus,
  GapFinding,
  GapSeverity,
  ImplementationStatus,
  OrgProfile,
  PolicyKey,
  ReadinessPoint,
  RiskItem,
  RiskStatus,
  TaskStatus,
  TrustCategory,
} from '../types/compliance';

export const TRUST_CATEGORIES: TrustCategory[] = [
  'Security',
  'Availability',
  'Processing Integrity',
  'Confidentiality',
  'Privacy',
];

export const CATEGORY_CODES: Record<TrustCategory, string> = {
  Security: 'CC',
  Availability: 'A',
  'Processing Integrity': 'PI',
  Confidentiality: 'C',
  Privacy: 'P',
};

export const CONTROL_PRIORITIES: ControlPriority[] = ['Critical', 'High', 'Medium', 'Low'];
export const IMPLEMENTATION_STATUSES: ImplementationStatus[] = [
  'Implemented',
  'In Progress',
  'Needs Review',
  'Not Started',
];
export const EVIDENCE_STATUSES: EvidenceStatus[] = [
  'Verified',
  'Pending Review',
  'Expiring Soon',
  'Expired',
  'Missing',
];
export const EVIDENCE_REVIEW_STATUSES: EvidenceReviewStatus[] = [
  'Approved',
  'Pending Review',
  'Rejected',
  'Expired',
];
export const RISK_STATUSES: RiskStatus[] = ['Open', 'Mitigating', 'Accepted', 'Closed'];
export const TASK_PHASES: AuditTask['phase'][] = [
  'Scoping & Baseline',
  'Control Remediation',
  'Evidence Collection',
  'Readiness Review',
  'Fieldwork',
];
export const TASK_STATUSES: TaskStatus[] = ['Not Started', 'In Progress', 'Completed', 'Blocked'];
export const GAP_SEVERITIES: GapSeverity[] = ['Critical', 'High', 'Medium', 'Low'];
export const GAP_STATUSES: GapFinding['status'][] = [
  'Draft',
  'Approved as Risk',
  'Task Created',
  'Dismissed',
];
export const POLICY_KEYS_LIST: PolicyKey[] = [
  'information-security',
  'access-control',
  'incident-response',
  'change-management',
  'vendor-management',
  'backup-dr',
];

const CONTROL_ID_REGEX = /^[A-Za-z0-9._-]{2,20}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface DashboardMetrics {
  readinessScore: number;
  totalControls: number;
  implementedControls: number;
  inProgressControls: number;
  notStartedControls: number;
  needsReviewControls: number;
  verifiedControls: number;
  pendingEvidence: number;
  expiringEvidenceCount: number;
  expiredEvidenceCount: number;
  missingEvidenceControls: number;
  expiredEvidenceControls: number;
  evidenceCoveragePercent: number;
  openRisks: number;
  criticalRisks: number;
  criticalGaps: number;
  overdueTasks: number;
  daysUntilAudit: number;
}

export interface CategorySummary {
  category: TrustCategory;
  code: string;
  applicable: boolean;
  totalControls: number;
  implemented: number;
  inProgress: number;
  notStarted: number;
  readinessPercent: number;
  evidenceCoveragePercent: number;
  openGaps: number;
  owners: string[];
}

export function isValidIsoDate(dateStr: unknown): dateStr is string {
  if (typeof dateStr !== 'string' || !ISO_DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

/**
 * Pure risk score helper (Likelihood 1-5 x Impact 1-5 = 1..25).
 */
export function calculateRiskScore(likelihood: number, impact: number): number {
  const safeL = Math.max(1, Math.min(5, Math.round(likelihood)));
  const safeI = Math.max(1, Math.min(5, Math.round(impact)));
  return safeL * safeI;
}

/**
 * Maps numeric risk score (1..25) to standardized enterprise risk level.
 */
export function getRiskLevel(score: number): GapSeverity {
  if (score >= 16) return 'Critical';
  if (score >= 10) return 'High';
  if (score >= 5) return 'Medium';
  return 'Low';
}

/**
 * Calculates days between reference date and target YYYY-MM-DD date.
 */
export function daysUntil(targetDateStr: string, referenceDate: Date = new Date()): number {
  if (!targetDateStr) return 0;
  const target = new Date(`${targetDateStr}T00:00:00`);
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  if (Number.isNaN(target.getTime())) return 0;
  return Math.round((target.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
}

export type ExpirationState = 'Expired' | 'Expiring Soon' | 'Valid';

export function getEvidenceExpirationState(
  item: Pick<EvidenceItem, 'expirationDate' | 'reviewStatus'>,
  referenceDate: Date = new Date(),
  warningDays = 30
): ExpirationState {
  if (item.reviewStatus === 'Expired') return 'Expired';
  if (!isValidIsoDate(item.expirationDate)) return 'Expired';
  const remaining = daysUntil(item.expirationDate, referenceDate);
  if (remaining < 0) return 'Expired';
  if (remaining <= warningDays) return 'Expiring Soon';
  return 'Valid';
}

/**
 * Derives a single control's effective evidence status strictly from linked evidence records.
 * Expired evidence is NEVER treated as verified coverage.
 *
 * Precedence across linked evidence items:
 * 1. Any Approved + Valid (>30d until expiry) => 'Verified'
 * 2. Else any Approved + Expiring Soon (0..30d) => 'Expiring Soon'
 * 3. Else any non-expired Pending Review => 'Pending Review'
 * 4. Else any Expired record (by status or past expirationDate) => 'Expired'
 * 5. Else (no linked items or only Rejected items) => 'Missing'
 */
export function getEffectiveEvidenceStatus(
  controlId: string,
  evidence: EvidenceItem[],
  referenceDate: Date = new Date(),
  warningDays = 30
): EvidenceStatus {
  const targetKey = controlId.trim().toUpperCase();
  const linked = evidence.filter((item) =>
    item.linkedControlIds.some((linkedId) => linkedId.trim().toUpperCase() === targetKey)
  );
  if (linked.length === 0) return 'Missing';

  let hasExpiringSoonApproved = false;
  let hasPendingReview = false;
  let hasExpired = false;

  for (const item of linked) {
    const expState = getEvidenceExpirationState(item, referenceDate, warningDays);

    if (expState === 'Expired') {
      hasExpired = true;
      continue;
    }

    if (item.reviewStatus === 'Approved') {
      if (expState === 'Valid') return 'Verified';
      hasExpiringSoonApproved = true;
    } else if (item.reviewStatus === 'Pending Review') {
      hasPendingReview = true;
    }
    // Rejected records do not contribute to verified or pending coverage.
  }

  if (hasExpiringSoonApproved) return 'Expiring Soon';
  if (hasPendingReview) return 'Pending Review';
  if (hasExpired) return 'Expired';
  return 'Missing';
}

/**
 * Returns controls with evidenceStatus synchronized to live linked evidence records.
 */
export function getEffectiveControls(
  controls: Control[],
  evidence: EvidenceItem[],
  referenceDate: Date = new Date()
): Control[] {
  return controls.map((control) => {
    const derived = getEffectiveEvidenceStatus(control.id, evidence, referenceDate);
    if (control.evidenceStatus === derived) return control;
    return { ...control, evidenceStatus: derived };
  });
}

export function isTaskOverdue(
  task: Pick<AuditTask, 'dueDate' | 'status'>,
  referenceDate: Date = new Date()
): boolean {
  if (task.status === 'Completed') return false;
  return daysUntil(task.dueDate, referenceDate) < 0;
}

/**
 * Internal planning estimate weighted score for a single control:
 * - Implementation accounts for 70%
 *   (Implemented=1.0, Needs Review=0.65, In Progress=0.5, Not Started=0.0)
 * - Effective evidence accounts for 30%
 *   (Verified=1.0, Expiring Soon=0.6, Pending Review=0.5, Expired=0.0, Missing=0.0)
 */
export function calculateControlScore(control: Control): number {
  const implWeightMap: Record<Control['implementationStatus'], number> = {
    Implemented: 1,
    'Needs Review': 0.65,
    'In Progress': 0.5,
    'Not Started': 0,
  };
  const evidenceWeightMap: Record<EvidenceStatus, number> = {
    Verified: 1,
    'Expiring Soon': 0.6,
    'Pending Review': 0.5,
    Expired: 0,
    Missing: 0,
  };
  const implScore = implWeightMap[control.implementationStatus] ?? 0;
  const evScore = evidenceWeightMap[control.evidenceStatus] ?? 0;
  return implScore * 0.7 + evScore * 0.3;
}

/**
 * Calculates internal planning readiness estimate across applicable categories.
 * When `evidence` is provided, derives effective evidence status directly from linked records.
 */
export function calculateReadinessScore(
  controls: Control[],
  applicableCategories: TrustCategory[],
  evidence?: EvidenceItem[],
  referenceDate: Date = new Date()
): number {
  const effective = evidence ? getEffectiveControls(controls, evidence, referenceDate) : controls;
  const scoped = effective.filter((c) => applicableCategories.includes(c.category));
  if (scoped.length === 0) return 0;
  const total = scoped.reduce((sum, control) => sum + calculateControlScore(control), 0);
  return Math.round((total / scoped.length) * 100);
}

export function calculateDashboardMetrics(
  profile: OrgProfile,
  controls: Control[],
  evidence: EvidenceItem[],
  risks: RiskItem[],
  tasks: AuditTask[],
  referenceDate: Date = new Date()
): DashboardMetrics {
  const effectiveControls = getEffectiveControls(controls, evidence, referenceDate);
  const scopedControls = effectiveControls.filter((c) =>
    profile.applicableCategories.includes(c.category)
  );
  const totalControls = scopedControls.length;
  const implementedControls = scopedControls.filter(
    (c) => c.implementationStatus === 'Implemented'
  ).length;
  const inProgressControls = scopedControls.filter(
    (c) => c.implementationStatus === 'In Progress'
  ).length;
  const notStartedControls = scopedControls.filter(
    (c) => c.implementationStatus === 'Not Started'
  ).length;
  const needsReviewControls = scopedControls.filter(
    (c) => c.implementationStatus === 'Needs Review'
  ).length;

  const verifiedControls = scopedControls.filter((c) => c.evidenceStatus === 'Verified').length;
  const missingEvidenceControls = scopedControls.filter((c) => c.evidenceStatus === 'Missing').length;
  const expiredEvidenceControls = scopedControls.filter((c) => c.evidenceStatus === 'Expired').length;
  const evidenceCoveragePercent =
    totalControls === 0 ? 0 : Math.round((verifiedControls / totalControls) * 100);

  const pendingEvidence = evidence.filter(
    (e) =>
      e.reviewStatus === 'Pending Review' &&
      getEvidenceExpirationState(e, referenceDate) !== 'Expired'
  ).length;
  const expiringEvidenceCount = evidence.filter(
    (e) => getEvidenceExpirationState(e, referenceDate) === 'Expiring Soon'
  ).length;
  const expiredEvidenceCount = evidence.filter(
    (e) => getEvidenceExpirationState(e, referenceDate) === 'Expired'
  ).length;

  const openRiskItems = risks.filter((r) => r.status === 'Open' || r.status === 'Mitigating');
  const openRisks = openRiskItems.length;
  const criticalRisks = openRiskItems.filter(
    (r) => getRiskLevel(calculateRiskScore(r.likelihood, r.impact)) === 'Critical'
  ).length;

  const criticalGaps = scopedControls.filter(
    (c) =>
      c.priority === 'Critical' &&
      (c.implementationStatus !== 'Implemented' ||
        c.evidenceStatus === 'Missing' ||
        c.evidenceStatus === 'Expired')
  ).length;

  const overdueTasks = tasks.filter((t) => isTaskOverdue(t, referenceDate)).length;
  const daysUntilAudit = daysUntil(profile.auditTargetDate, referenceDate);

  return {
    readinessScore: calculateReadinessScore(scopedControls, profile.applicableCategories),
    totalControls,
    implementedControls,
    inProgressControls,
    notStartedControls,
    needsReviewControls,
    verifiedControls,
    pendingEvidence,
    expiringEvidenceCount,
    expiredEvidenceCount,
    missingEvidenceControls,
    expiredEvidenceControls,
    evidenceCoveragePercent,
    openRisks,
    criticalRisks,
    criticalGaps,
    overdueTasks,
    daysUntilAudit,
  };
}

export function calculateCategorySummaries(
  controls: Control[],
  applicableCategories: TrustCategory[],
  evidence?: EvidenceItem[],
  referenceDate: Date = new Date()
): CategorySummary[] {
  const effective = evidence ? getEffectiveControls(controls, evidence, referenceDate) : controls;
  return TRUST_CATEGORIES.map((category) => {
    const items = effective.filter((c) => c.category === category);
    const total = items.length;
    const implemented = items.filter((c) => c.implementationStatus === 'Implemented').length;
    const inProgress = items.filter((c) => c.implementationStatus === 'In Progress').length;
    const notStarted = items.filter((c) => c.implementationStatus === 'Not Started').length;
    const verifiedEvidence = items.filter((c) => c.evidenceStatus === 'Verified').length;
    const openGaps = items.filter(
      (c) =>
        c.implementationStatus !== 'Implemented' ||
        c.evidenceStatus === 'Missing' ||
        c.evidenceStatus === 'Expired'
    ).length;
    const readinessPercent =
      total === 0
        ? 0
        : Math.round((items.reduce((sum, c) => sum + calculateControlScore(c), 0) / total) * 100);
    const evidenceCoveragePercent =
      total === 0 ? 0 : Math.round((verifiedEvidence / total) * 100);
    const owners = Array.from(new Set(items.map((c) => c.owner))).filter(Boolean);

    return {
      category,
      code: CATEGORY_CODES[category],
      applicable: applicableCategories.includes(category),
      totalControls: total,
      implemented,
      inProgress,
      notStarted,
      readinessPercent,
      evidenceCoveragePercent,
      openGaps,
      owners,
    };
  });
}

/**
 * Records or updates the live monthly readiness snapshot without duplicating the current month.
 * Retains up to 12 most recent snapshots.
 */
export function recordReadinessSnapshot(
  history: ReadinessPoint[],
  score: number,
  evidenceCoverage: number,
  referenceDate: Date = new Date()
): ReadinessPoint[] {
  const periodKey = `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(
    2,
    '0'
  )}`;
  const monthLabel = referenceDate.toLocaleDateString('en-US', { month: 'short' });
  const point: ReadinessPoint = {
    month: monthLabel,
    score: Math.max(0, Math.min(100, Math.round(score))),
    evidenceCoverage: Math.max(0, Math.min(100, Math.round(evidenceCoverage))),
    periodKey,
    recordedAt: referenceDate.toISOString(),
  };

  const existingIdx = history.findIndex(
    (entry) => entry.periodKey === periodKey || (!entry.periodKey && entry.month === monthLabel)
  );
  if (existingIdx >= 0) {
    const next = [...history];
    next[existingIdx] = point;
    return next.slice(-12);
  }
  return [...history, point].slice(-12);
}

/**
 * Escapes CSV cell values per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\n');
}

export function validateControlInput(input: {
  id: string;
  name: string;
  owner: string;
  description: string;
  lastReviewed?: string;
}): string | null {
  if (!input.id.trim()) return 'Control ID is required.';
  if (!CONTROL_ID_REGEX.test(input.id.trim())) {
    return 'Control ID must be 2-20 characters using letters, numbers, dots, underscores, or hyphens.';
  }
  if (input.name.trim().length < 3) return 'Control name must be at least 3 characters.';
  if (!input.owner.trim()) return 'Control owner is required.';
  if (input.description.trim().length < 10) {
    return 'Description must be at least 10 characters.';
  }
  if (input.lastReviewed !== undefined && !isValidIsoDate(input.lastReviewed)) {
    return 'Last reviewed date must be a valid YYYY-MM-DD date.';
  }
  return null;
}

function isNonEmptyString(value: unknown, maxLen = 4000): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

function isStringIn<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

/**
 * Complete runtime schema validator for imported / persisted workspace JSON.
 * Rejects invalid dates, scores, enums, duplicate IDs, and orphaned control references.
 */
export function validateAppState(
  candidate: unknown
): { ok: true; state: AppState } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'Backup payload must be a JSON object.' };
  }
  const obj = candidate as Record<string, unknown>;

  // Profile
  const profile = obj.profile as Record<string, unknown> | undefined;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return { ok: false, error: 'Missing or invalid "profile" object.' };
  }
  if (!isNonEmptyString(profile.name, 160)) {
    return { ok: false, error: 'profile.name must be a non-empty string.' };
  }
  if (!isNonEmptyString(profile.securityLead, 120)) {
    return { ok: false, error: 'profile.securityLead must be a non-empty string.' };
  }
  if (profile.framework !== 'SOC 2 Type I' && profile.framework !== 'SOC 2 Type II') {
    return { ok: false, error: 'profile.framework must be "SOC 2 Type I" or "SOC 2 Type II".' };
  }
  if (!isValidIsoDate(profile.auditTargetDate)) {
    return { ok: false, error: 'profile.auditTargetDate must be a valid YYYY-MM-DD date.' };
  }
  if (
    !Array.isArray(profile.applicableCategories) ||
    profile.applicableCategories.length === 0 ||
    !profile.applicableCategories.every((c) => isStringIn(c, TRUST_CATEGORIES))
  ) {
    return { ok: false, error: 'profile.applicableCategories must contain valid Trust Services categories.' };
  }
  if (!profile.applicableCategories.includes('Security')) {
    return { ok: false, error: 'profile.applicableCategories must include "Security" (Common Criteria).' };
  }
  if (
    typeof profile.observationWindowMonths !== 'number' ||
    !Number.isInteger(profile.observationWindowMonths) ||
    profile.observationWindowMonths < 1 ||
    profile.observationWindowMonths > 24
  ) {
    return { ok: false, error: 'profile.observationWindowMonths must be an integer between 1 and 24.' };
  }

  // Theme
  if (obj.theme !== 'dark' && obj.theme !== 'light') {
    return { ok: false, error: 'theme must be "dark" or "light".' };
  }

  // Controls
  if (!Array.isArray(obj.controls)) {
    return { ok: false, error: 'controls must be an array.' };
  }
  const controlIds = new Set<string>();
  const validatedControls: Control[] = [];
  for (let i = 0; i < obj.controls.length; i++) {
    const c = obj.controls[i] as Record<string, unknown>;
    if (!c || typeof c !== 'object') return { ok: false, error: `controls[${i}] must be an object.` };
    if (typeof c.id !== 'string' || !CONTROL_ID_REGEX.test(c.id.trim())) {
      return { ok: false, error: `controls[${i}].id is invalid.` };
    }
    const normalizedId = c.id.trim().toUpperCase();
    if (controlIds.has(normalizedId)) {
      return { ok: false, error: `Duplicate Control ID detected: "${c.id.trim()}".` };
    }
    controlIds.add(normalizedId);

    if (!isNonEmptyString(c.name, 200)) {
      return { ok: false, error: `controls[${i}].name must be a non-empty string.` };
    }
    if (!isStringIn(c.category, TRUST_CATEGORIES)) {
      return { ok: false, error: `controls[${i}].category is invalid.` };
    }
    if (!isNonEmptyString(c.description, 2000)) {
      return { ok: false, error: `controls[${i}].description must be a non-empty string.` };
    }
    if (!isNonEmptyString(c.owner, 120)) {
      return { ok: false, error: `controls[${i}].owner must be a non-empty string.` };
    }
    if (!isStringIn(c.priority, CONTROL_PRIORITIES)) {
      return { ok: false, error: `controls[${i}].priority is invalid.` };
    }
    if (!isStringIn(c.implementationStatus, IMPLEMENTATION_STATUSES)) {
      return { ok: false, error: `controls[${i}].implementationStatus is invalid.` };
    }
    if (!isStringIn(c.evidenceStatus, EVIDENCE_STATUSES)) {
      return { ok: false, error: `controls[${i}].evidenceStatus is invalid.` };
    }
    if (!isValidIsoDate(c.lastReviewed)) {
      return { ok: false, error: `controls[${i}].lastReviewed must be a valid YYYY-MM-DD date.` };
    }
    validatedControls.push({
      id: c.id.trim(),
      name: c.name.trim(),
      category: c.category,
      description: c.description.trim(),
      owner: c.owner.trim(),
      priority: c.priority,
      implementationStatus: c.implementationStatus,
      evidenceStatus: c.evidenceStatus,
      lastReviewed: c.lastReviewed,
      criteriaRef: typeof c.criteriaRef === 'string' && c.criteriaRef.trim() ? c.criteriaRef.trim() : c.id.trim(),
    });
  }

  // Evidence (must reference existing control IDs)
  if (!Array.isArray(obj.evidence)) {
    return { ok: false, error: 'evidence must be an array.' };
  }
  const evidenceIds = new Set<string>();
  const validatedEvidence: EvidenceItem[] = [];
  for (let i = 0; i < obj.evidence.length; i++) {
    const e = obj.evidence[i] as Record<string, unknown>;
    if (!e || typeof e !== 'object') return { ok: false, error: `evidence[${i}] must be an object.` };
    if (!isNonEmptyString(e.id, 60)) return { ok: false, error: `evidence[${i}].id is invalid.` };
    const evIdKey = e.id.trim().toUpperCase();
    if (evidenceIds.has(evIdKey)) {
      return { ok: false, error: `Duplicate Evidence ID detected: "${e.id.trim()}".` };
    }
    evidenceIds.add(evIdKey);

    if (!isNonEmptyString(e.title, 200)) return { ok: false, error: `evidence[${i}].title is invalid.` };
    if (!isNonEmptyString(e.owner, 120)) return { ok: false, error: `evidence[${i}].owner is invalid.` };
    if (!Array.isArray(e.linkedControlIds)) {
      return { ok: false, error: `evidence[${i}].linkedControlIds must be an array.` };
    }
    const cleanLinks: string[] = [];
    for (const rawLink of e.linkedControlIds) {
      if (typeof rawLink !== 'string' || !CONTROL_ID_REGEX.test(rawLink.trim())) {
        return { ok: false, error: `evidence[${i}] contains an invalid control identifier.` };
      }
      const key = rawLink.trim().toUpperCase();
      if (!controlIds.has(key)) {
        return {
          ok: false,
          error: `evidence[${i}] references unknown control "${rawLink.trim()}" (orphaned link).`,
        };
      }
      if (!cleanLinks.some((id) => id.toUpperCase() === key)) {
        const canonical = validatedControls.find((ctrl) => ctrl.id.toUpperCase() === key)?.id || rawLink.trim();
        cleanLinks.push(canonical);
      }
    }
    if (!isValidIsoDate(e.collectionDate)) {
      return { ok: false, error: `evidence[${i}].collectionDate must be a valid YYYY-MM-DD date.` };
    }
    if (!isValidIsoDate(e.expirationDate)) {
      return { ok: false, error: `evidence[${i}].expirationDate must be a valid YYYY-MM-DD date.` };
    }
    if (e.expirationDate < e.collectionDate) {
      return { ok: false, error: `evidence[${i}].expirationDate cannot precede collectionDate.` };
    }
    if (!isStringIn(e.reviewStatus, EVIDENCE_REVIEW_STATUSES)) {
      return { ok: false, error: `evidence[${i}].reviewStatus is invalid.` };
    }
    if (!isNonEmptyString(e.fileName, 200)) {
      return { ok: false, error: `evidence[${i}].fileName is invalid.` };
    }
    if (!isNonEmptyString(e.fileType, 20)) {
      return { ok: false, error: `evidence[${i}].fileType is invalid.` };
    }
    if (typeof e.fileSizeKb !== 'number' || !Number.isFinite(e.fileSizeKb) || e.fileSizeKb < 0 || e.fileSizeKb > 1_000_000) {
      return { ok: false, error: `evidence[${i}].fileSizeKb must be a non-negative number.` };
    }
    validatedEvidence.push({
      id: e.id.trim(),
      title: e.title.trim(),
      owner: e.owner.trim(),
      linkedControlIds: cleanLinks,
      collectionDate: e.collectionDate,
      expirationDate: e.expirationDate,
      reviewStatus: e.reviewStatus,
      fileName: e.fileName.trim(),
      fileType: e.fileType.trim().toUpperCase(),
      fileSizeKb: Math.round(e.fileSizeKb),
      notes: typeof e.notes === 'string' ? e.notes.slice(0, 2000) : '',
    });
  }

  // Risks
  if (!Array.isArray(obj.risks)) {
    return { ok: false, error: 'risks must be an array.' };
  }
  const riskIds = new Set<string>();
  const validatedRisks: RiskItem[] = [];
  for (let i = 0; i < obj.risks.length; i++) {
    const r = obj.risks[i] as Record<string, unknown>;
    if (!r || typeof r !== 'object') return { ok: false, error: `risks[${i}] must be an object.` };
    if (!isNonEmptyString(r.id, 60)) return { ok: false, error: `risks[${i}].id is invalid.` };
    const rKey = r.id.trim().toUpperCase();
    if (riskIds.has(rKey)) return { ok: false, error: `Duplicate Risk ID detected: "${r.id.trim()}".` };
    riskIds.add(rKey);

    if (!isNonEmptyString(r.title, 200)) return { ok: false, error: `risks[${i}].title is invalid.` };
    if (!isStringIn(r.category, TRUST_CATEGORIES)) return { ok: false, error: `risks[${i}].category is invalid.` };
    if (typeof r.likelihood !== 'number' || !Number.isInteger(r.likelihood) || r.likelihood < 1 || r.likelihood > 5) {
      return { ok: false, error: `risks[${i}].likelihood must be an integer between 1 and 5.` };
    }
    if (typeof r.impact !== 'number' || !Number.isInteger(r.impact) || r.impact < 1 || r.impact > 5) {
      return { ok: false, error: `risks[${i}].impact must be an integer between 1 and 5.` };
    }
    if (!isNonEmptyString(r.owner, 120)) return { ok: false, error: `risks[${i}].owner is invalid.` };
    if (!isValidIsoDate(r.dueDate)) return { ok: false, error: `risks[${i}].dueDate must be a valid YYYY-MM-DD date.` };
    if (!isStringIn(r.status, RISK_STATUSES)) return { ok: false, error: `risks[${i}].status is invalid.` };
    let linkedControlId: string | undefined;
    if (r.linkedControlId !== undefined && r.linkedControlId !== '') {
      if (typeof r.linkedControlId !== 'string' || !CONTROL_ID_REGEX.test(r.linkedControlId.trim())) {
        return { ok: false, error: `risks[${i}].linkedControlId is invalid.` };
      }
      if (!controlIds.has(r.linkedControlId.trim().toUpperCase())) {
        return {
          ok: false,
          error: `risks[${i}] references unknown control "${r.linkedControlId.trim()}".`,
        };
      }
      linkedControlId = validatedControls.find(
        (ctrl) => ctrl.id.toUpperCase() === r.linkedControlId!.toString().trim().toUpperCase()
      )?.id;
    }
    validatedRisks.push({
      id: r.id.trim(),
      title: r.title.trim(),
      description: typeof r.description === 'string' ? r.description.slice(0, 2000) : '',
      category: r.category,
      likelihood: r.likelihood as 1 | 2 | 3 | 4 | 5,
      impact: r.impact as 1 | 2 | 3 | 4 | 5,
      owner: r.owner.trim(),
      mitigationPlan: typeof r.mitigationPlan === 'string' ? r.mitigationPlan.slice(0, 2000) : '',
      dueDate: r.dueDate,
      status: r.status,
      linkedControlId,
    });
  }

  // Tasks
  if (!Array.isArray(obj.tasks)) {
    return { ok: false, error: 'tasks must be an array.' };
  }
  const taskIds = new Set<string>();
  const validatedTasks: AuditTask[] = [];
  for (let i = 0; i < obj.tasks.length; i++) {
    const t = obj.tasks[i] as Record<string, unknown>;
    if (!t || typeof t !== 'object') return { ok: false, error: `tasks[${i}] must be an object.` };
    if (!isNonEmptyString(t.id, 60)) return { ok: false, error: `tasks[${i}].id is invalid.` };
    const tKey = t.id.trim().toUpperCase();
    if (taskIds.has(tKey)) return { ok: false, error: `Duplicate Task ID detected: "${t.id.trim()}".` };
    taskIds.add(tKey);
    if (!isNonEmptyString(t.title, 200)) return { ok: false, error: `tasks[${i}].title is invalid.` };
    if (!isStringIn(t.phase, TASK_PHASES)) return { ok: false, error: `tasks[${i}].phase is invalid.` };
    if (!isNonEmptyString(t.owner, 120)) return { ok: false, error: `tasks[${i}].owner is invalid.` };
    if (!isValidIsoDate(t.dueDate)) return { ok: false, error: `tasks[${i}].dueDate must be a valid YYYY-MM-DD date.` };
    if (!isStringIn(t.status, TASK_STATUSES)) return { ok: false, error: `tasks[${i}].status is invalid.` };
    validatedTasks.push({
      id: t.id.trim(),
      title: t.title.trim(),
      phase: t.phase,
      owner: t.owner.trim(),
      dueDate: t.dueDate,
      status: t.status,
      description: typeof t.description === 'string' ? t.description.slice(0, 2000) : '',
    });
  }

  // Gaps
  if (!Array.isArray(obj.gaps)) {
    return { ok: false, error: 'gaps must be an array.' };
  }
  const gapIds = new Set<string>();
  const validatedGaps: GapFinding[] = [];
  for (let i = 0; i < obj.gaps.length; i++) {
    const g = obj.gaps[i] as Record<string, unknown>;
    if (!g || typeof g !== 'object') return { ok: false, error: `gaps[${i}] must be an object.` };
    if (!isNonEmptyString(g.id, 60)) return { ok: false, error: `gaps[${i}].id is invalid.` };
    const gKey = g.id.trim().toUpperCase();
    if (gapIds.has(gKey)) return { ok: false, error: `Duplicate Gap ID detected: "${g.id.trim()}".` };
    gapIds.add(gKey);
    if (!isNonEmptyString(g.title, 200)) return { ok: false, error: `gaps[${i}].title is invalid.` };
    if (!isStringIn(g.severity, GAP_SEVERITIES)) return { ok: false, error: `gaps[${i}].severity is invalid.` };
    if (!isStringIn(g.category, TRUST_CATEGORIES)) return { ok: false, error: `gaps[${i}].category is invalid.` };
    if (!isStringIn(g.status, GAP_STATUSES)) return { ok: false, error: `gaps[${i}].status is invalid.` };
    if (g.source !== 'Live Gemini' && g.source !== 'Demo Simulation') {
      return { ok: false, error: `gaps[${i}].source is invalid.` };
    }
    if (typeof g.targetDays !== 'number' || !Number.isInteger(g.targetDays) || g.targetDays < 1 || g.targetDays > 365) {
      return { ok: false, error: `gaps[${i}].targetDays must be an integer between 1 and 365.` };
    }
    if (!Array.isArray(g.remediationSteps) || !g.remediationSteps.every((s) => typeof s === 'string')) {
      return { ok: false, error: `gaps[${i}].remediationSteps must be an array of strings.` };
    }
    let linkedControlId: string | undefined;
    if (g.linkedControlId !== undefined && g.linkedControlId !== '') {
      if (typeof g.linkedControlId !== 'string' || !CONTROL_ID_REGEX.test(g.linkedControlId.trim())) {
        return { ok: false, error: `gaps[${i}].linkedControlId is invalid.` };
      }
      if (!controlIds.has(g.linkedControlId.trim().toUpperCase())) {
        return {
          ok: false,
          error: `gaps[${i}] references unknown control "${g.linkedControlId.trim()}".`,
        };
      }
      linkedControlId = validatedControls.find(
        (ctrl) => ctrl.id.toUpperCase() === g.linkedControlId!.toString().trim().toUpperCase()
      )?.id;
    }
    validatedGaps.push({
      id: g.id.trim(),
      title: g.title.trim(),
      severity: g.severity,
      category: g.category,
      linkedControlId,
      issueSummary: typeof g.issueSummary === 'string' ? g.issueSummary.slice(0, 1000) : '',
      potentialRisk: typeof g.potentialRisk === 'string' ? g.potentialRisk.slice(0, 1000) : '',
      remediationSteps: g.remediationSteps.slice(0, 10).map((s) => s.slice(0, 400)),
      suggestedOwner: typeof g.suggestedOwner === 'string' ? g.suggestedOwner.slice(0, 120) : profile.securityLead,
      targetDays: g.targetDays,
      status: g.status,
      source: g.source,
      createdAt: typeof g.createdAt === 'string' ? g.createdAt : new Date().toISOString(),
    });
  }

  // Policies
  if (!obj.policies || typeof obj.policies !== 'object' || Array.isArray(obj.policies)) {
    return { ok: false, error: 'policies must be an object containing all 6 standard policies.' };
  }
  const policiesObj = obj.policies as Record<string, unknown>;
  for (const key of POLICY_KEYS_LIST) {
    const p = policiesObj[key] as Record<string, unknown> | undefined;
    if (!p || typeof p !== 'object') {
      return { ok: false, error: `policies.${key} is missing.` };
    }
    if (!isNonEmptyString(p.title, 160) || typeof p.content !== 'string') {
      return { ok: false, error: `policies.${key} has invalid title or content.` };
    }
    if (p.status !== 'Draft' && p.status !== 'In Review' && p.status !== 'Approved') {
      return { ok: false, error: `policies.${key}.status is invalid.` };
    }
    if (p.source !== 'Template' && p.source !== 'Live Gemini' && p.source !== 'Demo Simulation') {
      return { ok: false, error: `policies.${key}.source is invalid.` };
    }
  }

  // Activity
  if (!Array.isArray(obj.activity)) {
    return { ok: false, error: 'activity must be an array.' };
  }
  const validatedActivity = obj.activity
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .slice(0, 50)
    .map((entry, idx) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `ACT-IMP-${idx}`,
      timestamp: typeof entry.timestamp === 'string' ? entry.timestamp : new Date().toISOString(),
      actor: typeof entry.actor === 'string' ? entry.actor.slice(0, 120) : 'Imported',
      action: typeof entry.action === 'string' ? entry.action.slice(0, 200) : 'updated record',
      target: typeof entry.target === 'string' ? entry.target.slice(0, 200) : '',
      area: isStringIn(entry.area, ['Controls', 'Evidence', 'Risks', 'Policies', 'Timeline', 'AI Analysis', 'Settings'] as const)
        ? entry.area
        : 'Settings',
    }));

  // Readiness history
  if (!Array.isArray(obj.readinessHistory)) {
    return { ok: false, error: 'readinessHistory must be an array.' };
  }
  const validatedHistory: ReadinessPoint[] = [];
  for (let i = 0; i < obj.readinessHistory.length; i++) {
    const pt = obj.readinessHistory[i] as Record<string, unknown>;
    if (!pt || typeof pt !== 'object' || !isNonEmptyString(pt.month, 20)) {
      return { ok: false, error: `readinessHistory[${i}] is invalid.` };
    }
    if (typeof pt.score !== 'number' || !Number.isFinite(pt.score) || pt.score < 0 || pt.score > 100) {
      return { ok: false, error: `readinessHistory[${i}].score must be between 0 and 100.` };
    }
    if (
      typeof pt.evidenceCoverage !== 'number' ||
      !Number.isFinite(pt.evidenceCoverage) ||
      pt.evidenceCoverage < 0 ||
      pt.evidenceCoverage > 100
    ) {
      return { ok: false, error: `readinessHistory[${i}].evidenceCoverage must be between 0 and 100.` };
    }
    validatedHistory.push({
      month: pt.month.trim(),
      score: Math.round(pt.score),
      evidenceCoverage: Math.round(pt.evidenceCoverage),
      ...(typeof pt.periodKey === 'string' && /^\d{4}-\d{2}$/.test(pt.periodKey) ? { periodKey: pt.periodKey } : {}),
      ...(typeof pt.recordedAt === 'string' ? { recordedAt: pt.recordedAt } : {}),
    });
  }

  // Synchronize control.evidenceStatus strictly from validated linked evidence records
  const syncedControls = getEffectiveControls(validatedControls, validatedEvidence);

  return {
    ok: true,
    state: {
      profile: {
        name: profile.name.trim(),
        industry: typeof profile.industry === 'string' ? profile.industry.trim().slice(0, 160) : '',
        cloudEnvironment:
          typeof profile.cloudEnvironment === 'string' ? profile.cloudEnvironment.trim().slice(0, 200) : '',
        framework: profile.framework,
        securityLead: profile.securityLead.trim(),
        auditTargetDate: profile.auditTargetDate,
        applicableCategories: Array.from(new Set(profile.applicableCategories)) as TrustCategory[],
        observationWindowMonths: profile.observationWindowMonths,
      },
      theme: obj.theme,
      controls: syncedControls,
      evidence: validatedEvidence,
      risks: validatedRisks,
      tasks: validatedTasks,
      gaps: validatedGaps,
      policies: policiesObj as AppState['policies'],
      activity: validatedActivity,
      readinessHistory: validatedHistory.slice(-12),
    },
  };
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRelativeTime(isoString: string, now: Date = new Date()): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  const diffMin = Math.round((now.getTime() - parsed.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatShortDate(isoString);
}

/**
 * Generates a unique local ID without unsafe Math.random reliance for keys.
 */
export function generateId(prefix: string): string {
  const timePart = Date.now().toString(36).slice(-5).toUpperCase();
  const randPart =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? Array.from(crypto.getRandomValues(new Uint8Array(2)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()
      : Math.floor(Math.random() * 65535)
          .toString(16)
          .padStart(4, '0')
          .toUpperCase();
  return `${prefix}-${timePart}${randPart}`;
}
