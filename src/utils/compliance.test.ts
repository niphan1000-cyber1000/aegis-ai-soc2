import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRiskScore,
  getRiskLevel,
  calculateControlScore,
  calculateReadinessScore,
  calculateDashboardMetrics,
  calculateCategorySummaries,
  getEvidenceExpirationState,
  getEffectiveEvidenceStatus,
  getEffectiveControls,
  recordReadinessSnapshot,
  isTaskOverdue,
  escapeCsvCell,
  buildCsvDocument,
  validateControlInput,
  validateAppState,
  isValidIsoDate,
} from './compliance';
import { createInitialState } from '../data/seedData';
import type { AuditTask, Control, EvidenceItem, OrgProfile, RiskItem } from '../types/compliance';

const REF_DATE = new Date('2026-12-23T00:00:00');

function makeControl(overrides: Partial<Control> = {}): Control {
  return {
    id: 'CC6.1',
    name: 'Access Control',
    category: 'Security',
    description: 'Enforce role-based access control',
    owner: 'Alice',
    priority: 'Critical',
    implementationStatus: 'Implemented',
    evidenceStatus: 'Verified',
    lastReviewed: '2026-11-01',
    criteriaRef: 'CC6.1',
    ...overrides,
  };
}

function makeEvidence(overrides: Partial<EvidenceItem> = {}): EvidenceItem {
  return {
    id: 'EV-1',
    title: 'IAM MFA Export',
    owner: 'Alice',
    linkedControlIds: ['CC6.1'],
    collectionDate: '2026-11-01',
    expirationDate: '2027-06-01',
    reviewStatus: 'Approved',
    fileName: 'iam-mfa.csv',
    fileType: 'CSV',
    fileSizeKb: 120,
    notes: 'Demo metadata',
    ...overrides,
  };
}

test('calculateRiskScore clamps bounds and multiplies accurately', () => {
  assert.equal(calculateRiskScore(5, 5), 25);
  assert.equal(calculateRiskScore(3, 4), 12);
  assert.equal(calculateRiskScore(1, 1), 1);
  assert.equal(calculateRiskScore(0, 7), 5);
  assert.equal(calculateRiskScore(-2, -1), 1);
});

test('getRiskLevel maps scores to enterprise risk tiers', () => {
  assert.equal(getRiskLevel(25), 'Critical');
  assert.equal(getRiskLevel(16), 'Critical');
  assert.equal(getRiskLevel(15), 'High');
  assert.equal(getRiskLevel(10), 'High');
  assert.equal(getRiskLevel(9), 'Medium');
  assert.equal(getRiskLevel(5), 'Medium');
  assert.equal(getRiskLevel(4), 'Low');
  assert.equal(getRiskLevel(1), 'Low');
});

test('calculateControlScore uses 70/30 implementation and evidence weights and zero for Expired/Missing', () => {
  assert.equal(calculateControlScore(makeControl({ evidenceStatus: 'Verified' })), 1);
  assert.equal(
    calculateControlScore(makeControl({ implementationStatus: 'In Progress', evidenceStatus: 'Missing' })),
    0.35
  );
  assert.equal(
    calculateControlScore(makeControl({ implementationStatus: 'Implemented', evidenceStatus: 'Expired' })),
    0.7
  );
  assert.equal(
    calculateControlScore(makeControl({ implementationStatus: 'Not Started', evidenceStatus: 'Missing' })),
    0
  );
});

test('getEffectiveEvidenceStatus handles missing, pending, verified, expiring soon, expired, and deleted evidence', () => {
  // Missing evidence
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [], REF_DATE), 'Missing');

  // Pending Review (unexpired)
  const pending = makeEvidence({ reviewStatus: 'Pending Review', expirationDate: '2027-06-01' });
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [pending], REF_DATE), 'Pending Review');

  // Approved + Valid => Verified
  const verified = makeEvidence({ reviewStatus: 'Approved', expirationDate: '2027-06-01' });
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [verified], REF_DATE), 'Verified');

  // Approved + Expiring Soon (<= 30 days)
  const expiringSoon = makeEvidence({ reviewStatus: 'Approved', expirationDate: '2027-01-10' });
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [expiringSoon], REF_DATE), 'Expiring Soon');

  // Approved but past expirationDate => MUST be Expired (excluded from verified)
  const expiredByDate = makeEvidence({ reviewStatus: 'Approved', expirationDate: '2026-12-01' });
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [expiredByDate], REF_DATE), 'Expired');

  // Explicitly marked Expired even with future date => Expired
  const expiredByStatus = makeEvidence({ reviewStatus: 'Expired', expirationDate: '2027-12-01' });
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [expiredByStatus], REF_DATE), 'Expired');

  // Rejected only => Missing
  const rejected = makeEvidence({ reviewStatus: 'Rejected', expirationDate: '2027-12-01' });
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [rejected], REF_DATE), 'Missing');

  // One expired + one valid approved => Verified
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [expiredByDate, verified], REF_DATE), 'Verified');

  // Deleting verified record while expired remains => drops back to Expired
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [expiredByDate], REF_DATE), 'Expired');

  // Deleting last linked evidence => Missing
  assert.equal(getEffectiveEvidenceStatus('CC6.1', [], REF_DATE), 'Missing');
});

test('readiness score recalculates accurately when evidence is missing, pending, verified, expired, or deleted', () => {
  const control = makeControl({ implementationStatus: 'Implemented', evidenceStatus: 'Verified' });

  // Stale claim "Verified" on control MUST NOT inflate score when no linked evidence exists
  assert.equal(calculateReadinessScore([control], ['Security'], [], REF_DATE), 70);

  // Pending evidence => 70 + (0.5 * 30) = 85
  const pendingEv = makeEvidence({ reviewStatus: 'Pending Review', expirationDate: '2027-06-01' });
  assert.equal(calculateReadinessScore([control], ['Security'], [pendingEv], REF_DATE), 85);

  // Approved & valid => 100
  const validEv = makeEvidence({ reviewStatus: 'Approved', expirationDate: '2027-06-01' });
  assert.equal(calculateReadinessScore([control], ['Security'], [validEv], REF_DATE), 100);

  // Expired evidence => automatically excluded from verified coverage => drops to 70
  const expiredEv = makeEvidence({ reviewStatus: 'Approved', expirationDate: '2026-12-01' });
  assert.equal(calculateReadinessScore([control], ['Security'], [expiredEv], REF_DATE), 70);

  // Deleted evidence => 70
  const synced = getEffectiveControls([control], [], REF_DATE);
  assert.equal(synced[0].evidenceStatus, 'Missing');
});

test('calculateReadinessScore scopes to applicable Trust Services categories', () => {
  const controls: Control[] = [
    makeControl({ id: 'CC6.1', category: 'Security', implementationStatus: 'Implemented', evidenceStatus: 'Verified' }),
    makeControl({ id: 'P1.1', category: 'Privacy', implementationStatus: 'Not Started', evidenceStatus: 'Missing' }),
  ];
  assert.equal(calculateReadinessScore(controls, ['Security']), 100);
  assert.equal(calculateReadinessScore(controls, ['Security', 'Privacy']), 50);
  assert.equal(calculateReadinessScore([], ['Security']), 0);
});

test('getEvidenceExpirationState identifies Expired, Expiring Soon, Valid, and invalid dates', () => {
  assert.equal(getEvidenceExpirationState({ expirationDate: '2026-12-10', reviewStatus: 'Approved' }, REF_DATE), 'Expired');
  assert.equal(getEvidenceExpirationState({ expirationDate: '2027-01-10', reviewStatus: 'Approved' }, REF_DATE), 'Expiring Soon');
  assert.equal(getEvidenceExpirationState({ expirationDate: '2027-06-01', reviewStatus: 'Approved' }, REF_DATE), 'Valid');
  assert.equal(getEvidenceExpirationState({ expirationDate: '2027-06-01', reviewStatus: 'Expired' }, REF_DATE), 'Expired');
  assert.equal(getEvidenceExpirationState({ expirationDate: 'not-a-date', reviewStatus: 'Approved' }, REF_DATE), 'Expired');
});

test('isTaskOverdue respects Completed status and date comparison', () => {
  assert.equal(isTaskOverdue({ dueDate: '2026-12-01', status: 'In Progress' }, REF_DATE), true);
  assert.equal(isTaskOverdue({ dueDate: '2026-12-01', status: 'Completed' }, REF_DATE), false);
  assert.equal(isTaskOverdue({ dueDate: '2027-01-15', status: 'Not Started' }, REF_DATE), false);
});

test('calculateDashboardMetrics derives live evidence coverage and excludes expired evidence', () => {
  const profile: OrgProfile = {
    name: 'Test Corp',
    industry: 'SaaS',
    cloudEnvironment: 'AWS',
    framework: 'SOC 2 Type II',
    securityLead: 'Lead',
    auditTargetDate: '2027-01-22',
    applicableCategories: ['Security'],
    observationWindowMonths: 6,
  };
  const controls: Control[] = [
    makeControl({ id: 'CC1.1', implementationStatus: 'Implemented', evidenceStatus: 'Verified' }),
    makeControl({ id: 'CC6.2', implementationStatus: 'In Progress', evidenceStatus: 'Verified' }), // stale claim!
  ];
  const evidence: EvidenceItem[] = [
    makeEvidence({ id: 'EV-1', linkedControlIds: ['CC1.1'], reviewStatus: 'Approved', expirationDate: '2027-06-01' }),
    makeEvidence({ id: 'EV-2', linkedControlIds: ['CC6.2'], reviewStatus: 'Approved', expirationDate: '2026-12-01' }), // expired!
  ];
  const risks: RiskItem[] = [
    {
      id: 'RSK-1',
      title: 'Orphaned account',
      description: 'Unrevoked access',
      category: 'Security',
      likelihood: 4,
      impact: 5,
      owner: 'IT',
      mitigationPlan: 'Automate deprovisioning',
      dueDate: '2027-01-10',
      status: 'Open',
      linkedControlId: 'CC6.2',
    },
  ];
  const tasks: AuditTask[] = [
    {
      id: 'TSK-1',
      title: 'Collect SSO report',
      phase: 'Evidence Collection',
      owner: 'IT',
      dueDate: '2026-12-15',
      status: 'In Progress',
      description: 'Export logs',
    },
  ];

  const metrics = calculateDashboardMetrics(profile, controls, evidence, risks, tasks, REF_DATE);
  assert.equal(metrics.totalControls, 2);
  assert.equal(metrics.implementedControls, 1);
  assert.equal(metrics.verifiedControls, 1);
  assert.equal(metrics.evidenceCoveragePercent, 50);
  assert.equal(metrics.expiredEvidenceCount, 1);
  assert.equal(metrics.expiredEvidenceControls, 1);
  assert.equal(metrics.criticalGaps, 1);
  assert.equal(metrics.overdueTasks, 1);
  assert.equal(metrics.daysUntilAudit, 30);

  const summaries = calculateCategorySummaries(controls, ['Security'], evidence, REF_DATE);
  const sec = summaries.find((s) => s.category === 'Security');
  assert.equal(sec?.evidenceCoveragePercent, 50);
  assert.equal(sec?.openGaps, 1);
});

test('recordReadinessSnapshot updates existing month without duplicates', () => {
  const base = [{ month: 'Nov', score: 65, evidenceCoverage: 50, periodKey: '2026-11' }];
  const first = recordReadinessSnapshot(base, 72, 60, new Date('2026-12-10T12:00:00Z'));
  assert.equal(first.length, 2);
  assert.equal(first[1].periodKey, '2026-12');
  assert.equal(first[1].score, 72);

  const updated = recordReadinessSnapshot(first, 80, 70, new Date('2026-12-23T12:00:00Z'));
  assert.equal(updated.length, 2);
  assert.equal(updated[1].score, 80);
  assert.equal(updated[1].evidenceCoverage, 70);
});

test('validateAppState accepts valid seed state and rejects corrupt imports', () => {
  const valid = createInitialState();
  const okRes = validateAppState(valid);
  assert.equal(okRes.ok, true);

  // Reject duplicate Control IDs (case-insensitive)
  const dup = structuredClone(valid);
  dup.controls.push({ ...dup.controls[0], id: dup.controls[0].id.toLowerCase() });
  const dupRes = validateAppState(dup);
  assert.equal(dupRes.ok, false);
  assert.match(dupRes.ok ? '' : dupRes.error, /Duplicate Control ID/i);

  // Reject orphaned evidence control link
  const orphan = structuredClone(valid);
  orphan.evidence[0].linkedControlIds = ['NONEXISTENT-99'];
  const orphanRes = validateAppState(orphan);
  assert.equal(orphanRes.ok, false);
  assert.match(orphanRes.ok ? '' : orphanRes.error, /orphaned/i);

  // Reject invalid risk score
  const badRisk = structuredClone(valid);
  (badRisk.risks[0] as unknown as { likelihood: number }).likelihood = 9;
  assert.equal(validateAppState(badRisk).ok, false);

  // Reject invalid calendar date
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidIsoDate('2026-12-23'), true);
  const badDate = structuredClone(valid);
  badDate.profile.auditTargetDate = '2026-02-30';
  assert.equal(validateAppState(badDate).ok, false);

  // Reject invalid category
  const badCat = structuredClone(valid);
  (badCat.controls[0] as unknown as { category: string }).category = 'Invalid';
  assert.equal(validateAppState(badCat).ok, false);

  // Reject invalid control identifier
  const badId = structuredClone(valid);
  badId.controls[0].id = 'bad id!';
  assert.equal(validateAppState(badId).ok, false);

  // Reject expiration before collection
  const badEvDate = structuredClone(valid);
  badEvDate.evidence[0].collectionDate = '2027-05-01';
  badEvDate.evidence[0].expirationDate = '2027-01-01';
  assert.equal(validateAppState(badEvDate).ok, false);
});

test('escapeCsvCell protects against formula injection and quotes commas', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+123'), "'+123");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  assert.equal(buildCsvDocument(['A', 'B'], [['x,1', '@bad']]), 'A,B\n"x,1",\'@bad');
});

test('validateControlInput rejects invalid IDs, short fields, and invalid dates', () => {
  assert.ok(validateControlInput({ id: '', name: 'Test', owner: 'Me', description: 'Valid description text' }));
  assert.ok(validateControlInput({ id: 'bad id!', name: 'Test', owner: 'Me', description: 'Valid description text' }));
  assert.ok(validateControlInput({ id: 'CC6.1', name: 'Hi', owner: 'Me', description: 'Valid description text' }));
  assert.ok(
    validateControlInput({
      id: 'CC6.1',
      name: 'MFA Policy',
      owner: 'SecOps',
      description: 'Require MFA for all cloud console logins.',
      lastReviewed: '2026-13-45',
    })
  );
  assert.equal(
    validateControlInput({
      id: 'CC6.1',
      name: 'MFA Policy',
      owner: 'SecOps',
      description: 'Require MFA for all cloud console logins.',
      lastReviewed: '2026-12-23',
    }),
    null
  );
});
