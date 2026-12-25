import { RCA_SCHEMA_VERSION, type IncidentRecord, type RcaStoreV1 } from '../types/rca';

export const SEED_INCIDENTS: IncidentRecord[] = [
  {
    id: 'INC-2026-014',
    title: 'Overdue Critical Container CVEs Detected in Production Cluster',
    summary:
      'Scheduled Trivy scan flagged unpatched OpenSSL and runtime vulnerabilities across ap-southeast-1 EKS worker images past the 14-day remediation SLA; linked vulnerability scan evidence EV-205 expired.',
    severity: 'SEV-2',
    status: 'Investigating',
    category: 'Security',
    detectedAt: '2026-12-18',
    owner: 'Narin S.',
    affectedService: 'prod-eks-api-cluster',
    linkedControlIds: ['CC7.1', 'CC7.3', 'CC8.1'],
    rawNotes:
      'Escalation from platform pipeline after base image rebuild job failed silently during nightly schedule. Automated ticket routing missed secondary owner.',
  },
  {
    id: 'INC-2026-011',
    title: 'Delayed Revocation of Privileged Contractor Session',
    summary:
      'During quarterly access review preparation, one temporary read-only diagnostic role remained active 36 hours beyond contract end date before automated offboarding swept the account.',
    severity: 'SEV-2',
    status: 'Contained',
    category: 'Security',
    detectedAt: '2026-12-09',
    resolvedAt: '2026-12-10',
    owner: 'David Park',
    affectedService: 'aws-iam-sso-portal',
    linkedControlIds: ['CC6.2', 'CC6.3', 'CC7.4'],
    rawNotes:
      'No unauthorized data egress observed in CloudTrail metadata review. Root discrepancy traced to manual HRIS contractor end-date entry delay.',
  },
  {
    id: 'INC-2026-008',
    title: 'Staging Disaster Recovery Restore Exceeded Target RTO Window',
    summary:
      'Monthly DR failover drill completed cleanly with zero data loss, but database snapshot rehydration took 58 minutes versus the 45-minute target RTO documented in the Backup & DR Policy.',
    severity: 'SEV-3',
    status: 'Resolved',
    category: 'Availability',
    detectedAt: '2026-11-29',
    resolvedAt: '2026-12-02',
    owner: 'Alex Rivera',
    affectedService: 'rds-postgres-replica',
    linkedControlIds: ['A1.2', 'A1.3'],
    rawNotes:
      'Bottleneck isolated to sequential index rebuild and single-region KMS decrypt throughput during cold restore.',
  },
];

export function createInitialRcaStore(): RcaStoreV1 {
  return {
    schemaVersion: RCA_SCHEMA_VERSION,
    incidents: SEED_INCIDENTS.map((item) => ({ ...item, linkedControlIds: [...item.linkedControlIds] })),
    reports: {},
  };
}
