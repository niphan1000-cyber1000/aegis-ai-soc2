import type {
  Control,
  EvidenceItem,
  GapSeverity,
  OrgProfile,
  RiskItem,
  TrustCategory,
  AuditTask,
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

export interface DashboardMetrics {
  readinessScore: number;
  totalControls: number;
  implementedControls: number;
  inProgressControls: number;
  notStartedControls: number;
  needsReviewControls: number;
  pendingEvidence: number;
  expiringEvidenceCount: number;
  expiredEvidenceCount: number;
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
  const remaining = daysUntil(item.expirationDate, referenceDate);
  if (remaining < 0) return 'Expired';
  if (remaining <= warningDays) return 'Expiring Soon';
  return 'Valid';
}

export function isTaskOverdue(
  task: Pick<AuditTask, 'dueDate' | 'status'>,
  referenceDate: Date = new Date()
): boolean {
  if (task.status === 'Completed') return false;
  return daysUntil(task.dueDate, referenceDate) < 0;
}

/**
 * Weighted readiness score across applicable controls:
 * - Implementation accounts for 70% of control score
 *   (Implemented=1.0, In Progress=0.5, Needs Review=0.65, Not Started=0.0)
 * - Evidence accounts for 30% of control score
 *   (Verified=1.0, Pending Review=0.5, Expiring Soon=0.6, Missing=0.0)
 */
export function calculateControlScore(control: Control): number {
  const implWeightMap: Record<Control['implementationStatus'], number> = {
    Implemented: 1,
    'Needs Review': 0.65,
    'In Progress': 0.5,
    'Not Started': 0,
  };
  const evidenceWeightMap: Record<Control['evidenceStatus'], number> = {
    Verified: 1,
    'Expiring Soon': 0.6,
    'Pending Review': 0.5,
    Missing: 0,
  };
  const implScore = implWeightMap[control.implementationStatus] ?? 0;
  const evScore = evidenceWeightMap[control.evidenceStatus] ?? 0;
  return implScore * 0.7 + evScore * 0.3;
}

export function calculateReadinessScore(
  controls: Control[],
  applicableCategories: TrustCategory[]
): number {
  const scoped = controls.filter((c) => applicableCategories.includes(c.category));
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
  const scopedControls = controls.filter((c) =>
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

  const verifiedEvidenceControls = scopedControls.filter(
    (c) => c.evidenceStatus === 'Verified'
  ).length;
  const evidenceCoveragePercent =
    totalControls === 0 ? 0 : Math.round((verifiedEvidenceControls / totalControls) * 100);

  const pendingEvidence = evidence.filter((e) => e.reviewStatus === 'Pending Review').length;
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
      (c.implementationStatus !== 'Implemented' || c.evidenceStatus === 'Missing')
  ).length;

  const overdueTasks = tasks.filter((t) => isTaskOverdue(t, referenceDate)).length;
  const daysUntilAudit = daysUntil(profile.auditTargetDate, referenceDate);

  return {
    readinessScore: calculateReadinessScore(controls, profile.applicableCategories),
    totalControls,
    implementedControls,
    inProgressControls,
    notStartedControls,
    needsReviewControls,
    pendingEvidence,
    expiringEvidenceCount,
    expiredEvidenceCount,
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
  applicableCategories: TrustCategory[]
): CategorySummary[] {
  return TRUST_CATEGORIES.map((category) => {
    const items = controls.filter((c) => c.category === category);
    const total = items.length;
    const implemented = items.filter((c) => c.implementationStatus === 'Implemented').length;
    const inProgress = items.filter((c) => c.implementationStatus === 'In Progress').length;
    const notStarted = items.filter((c) => c.implementationStatus === 'Not Started').length;
    const verifiedEvidence = items.filter((c) => c.evidenceStatus === 'Verified').length;
    const openGaps = items.filter(
      (c) => c.implementationStatus !== 'Implemented' || c.evidenceStatus === 'Missing'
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
}): string | null {
  if (!input.id.trim()) return 'Control ID is required.';
  if (!/^[A-Za-z0-9._-]{2,20}$/.test(input.id.trim())) {
    return 'Control ID must be 2-20 characters using letters, numbers, dots, underscores, or hyphens.';
  }
  if (input.name.trim().length < 3) return 'Control name must be at least 3 characters.';
  if (!input.owner.trim()) return 'Control owner is required.';
  if (input.description.trim().length < 10) {
    return 'Description must be at least 10 characters.';
  }
  return null;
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
