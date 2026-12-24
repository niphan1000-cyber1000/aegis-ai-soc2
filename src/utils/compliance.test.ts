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
  isTaskOverdue,
  escapeCsvCell,
  buildCsvDocument,
  validateControlInput,
} from './compliance';
import type { AuditTask, Control, EvidenceItem, OrgProfile, RiskItem } from '../types/compliance';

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

test('calculateControlScore uses 70/30 implementation and evidence weights', () => {
  const fullControl: Control = {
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
  };
  assert.equal(calculateControlScore(fullControl), 1);

  const partialControl: Control = {
    ...fullControl,
    implementationStatus: 'In Progress',
    evidenceStatus: 'Missing',
  };
  assert.equal(calculateControlScore(partialControl), 0.35);

  const zeroControl: Control = {
    ...fullControl,
    implementationStatus: 'Not Started',
    evidenceStatus: 'Missing',
  };
  assert.equal(calculateControlScore(zeroControl), 0);
});

test('calculateReadinessScore scopes to applicable Trust Services categories', () => {
  const controls: Control[] = [
    {
      id: 'CC6.1',
      name: 'RBAC',
      category: 'Security',
      description: 'Role based access',
      owner: 'Alice',
      priority: 'Critical',
      implementationStatus: 'Implemented',
      evidenceStatus: 'Verified',
      lastReviewed: '2026-12-01',
      criteriaRef: 'CC6.1',
    },
    {
      id: 'P1.1',
      name: 'Privacy Notice',
      category: 'Privacy',
      description: 'Publish notice',
      owner: 'Bob',
      priority: 'Low',
      implementationStatus: 'Not Started',
      evidenceStatus: 'Missing',
      lastReviewed: '2026-12-01',
      criteriaRef: 'P1.1',
    },
  ];
  assert.equal(calculateReadinessScore(controls, ['Security']), 100);
  assert.equal(calculateReadinessScore(controls, ['Security', 'Privacy']), 50);
  assert.equal(calculateReadinessScore([], ['Security']), 0);
});

test('getEvidenceExpirationState identifies Expired, Expiring Soon, and Valid', () => {
  const ref = new Date('2026-12-23T00:00:00');
  assert.equal(
    getEvidenceExpirationState({ expirationDate: '2026-12-10', reviewStatus: 'Approved' }, ref),
    'Expired'
  );
  assert.equal(
    getEvidenceExpirationState({ expirationDate: '2027-01-10', reviewStatus: 'Approved' }, ref),
    'Expiring Soon'
  );
  assert.equal(
    getEvidenceExpirationState({ expirationDate: '2027-06-01', reviewStatus: 'Approved' }, ref),
    'Valid'
  );
  assert.equal(
    getEvidenceExpirationState({ expirationDate: '2027-06-01', reviewStatus: 'Expired' }, ref),
    'Expired'
  );
});

test('isTaskOverdue respects Completed status and date comparison', () => {
  const ref = new Date('2026-12-23T00:00:00');
  assert.equal(isTaskOverdue({ dueDate: '2026-12-01', status: 'In Progress' }, ref), true);
  assert.equal(isTaskOverdue({ dueDate: '2026-12-01', status: 'Completed' }, ref), false);
  assert.equal(isTaskOverdue({ dueDate: '2027-01-15', status: 'Not Started' }, ref), false);
});

test('calculateDashboardMetrics aggregates live state accurately', () => {
  const ref = new Date('2026-12-23T00:00:00');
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
    {
      id: 'CC1.1',
      name: 'Code of Conduct',
      category: 'Security',
      description: 'Annual attestation',
      owner: 'HR',
      priority: 'Critical',
      implementationStatus: 'Implemented',
      evidenceStatus: 'Verified',
      lastReviewed: '2026-11-15',
      criteriaRef: 'CC1.1',
    },
    {
      id: 'CC6.2',
      name: 'Access Provisioning',
      category: 'Security',
      description: 'Ticketed provisioning',
      owner: 'IT',
      priority: 'Critical',
      implementationStatus: 'In Progress',
      evidenceStatus: 'Missing',
      lastReviewed: '2026-11-10',
      criteriaRef: 'CC6.2',
    },
  ];
  const evidence: EvidenceItem[] = [
    {
      id: 'EV-1',
      title: 'HR Log',
      owner: 'HR',
      linkedControlIds: ['CC1.1'],
      collectionDate: '2026-10-01',
      expirationDate: '2027-01-05',
      reviewStatus: 'Pending Review',
      fileName: 'hr-log.pdf',
      fileType: 'PDF',
      fileSizeKb: 240,
      notes: 'demo',
    },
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

  const metrics = calculateDashboardMetrics(profile, controls, evidence, risks, tasks, ref);
  assert.equal(metrics.totalControls, 2);
  assert.equal(metrics.implementedControls, 1);
  assert.equal(metrics.pendingEvidence, 1);
  assert.equal(metrics.expiringEvidenceCount, 1);
  assert.equal(metrics.openRisks, 1);
  assert.equal(metrics.criticalRisks, 1);
  assert.equal(metrics.criticalGaps, 1);
  assert.equal(metrics.overdueTasks, 1);
  assert.equal(metrics.daysUntilAudit, 30);
  assert.equal(metrics.evidenceCoveragePercent, 50);

  const summaries = calculateCategorySummaries(controls, ['Security']);
  const sec = summaries.find((s) => s.category === 'Security');
  assert.equal(sec?.totalControls, 2);
  assert.equal(sec?.openGaps, 1);
});

test('escapeCsvCell protects against formula injection and quotes commas', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+123'), "'+123");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  assert.equal(buildCsvDocument(['A', 'B'], [['x,1', '@bad']]), 'A,B\n"x,1",\'@bad');
});

test('validateControlInput rejects invalid IDs and short fields', () => {
  assert.ok(validateControlInput({ id: '', name: 'Test', owner: 'Me', description: 'Valid description text' }));
  assert.ok(validateControlInput({ id: 'bad id!', name: 'Test', owner: 'Me', description: 'Valid description text' }));
  assert.ok(validateControlInput({ id: 'CC6.1', name: 'Hi', owner: 'Me', description: 'Valid description text' }));
  assert.equal(
    validateControlInput({ id: 'CC6.1', name: 'MFA Policy', owner: 'SecOps', description: 'Require MFA for all cloud console logins.' }),
    null
  );
});
