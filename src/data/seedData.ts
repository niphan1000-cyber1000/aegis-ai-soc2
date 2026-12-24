import type { AppState, PolicyDraft, PolicyKey } from '../types/compliance';

const BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
    ? import.meta.env.BASE_URL
    : '/';

export const DEFAULT_ORG_AVATAR = `${BASE_URL}src/assets/images/ciso_avatar_profile_1798075220852.jpg`;

export const POLICY_META: Record<PolicyKey, { title: string; summary: string; criteria: string }> = {
  'information-security': {
    title: 'Information Security Policy',
    summary: 'Establishes governance, roles, acceptable use, and security program oversight.',
    criteria: 'CC1.1, CC1.2, CC2.1',
  },
  'access-control': {
    title: 'Access Control Policy',
    summary: 'Defines least-privilege RBAC, MFA, provisioning, quarterly reviews, and offboarding.',
    criteria: 'CC6.1, CC6.2, CC6.3',
  },
  'incident-response': {
    title: 'Incident Response Policy',
    summary: 'Outlines triage, severity tiers, containment, communications, and post-mortem review.',
    criteria: 'CC7.3, CC7.4, CC7.5',
  },
  'change-management': {
    title: 'Change Management Policy',
    summary: 'Covers code reviews, CI/CD approvals, testing, rollback procedures, and emergency changes.',
    criteria: 'CC8.1',
  },
  'vendor-management': {
    title: 'Vendor Management Policy',
    summary: 'Governs third-party risk assessments, SOC 2 collection, DPAs, and annual reviews.',
    criteria: 'CC9.2',
  },
  'backup-dr': {
    title: 'Backup and Disaster Recovery Policy',
    summary: 'Specifies RPO/RTO targets, encrypted snapshots, restoration testing, and failover plans.',
    criteria: 'A1.2, A1.3',
  },
};

export function buildTemplatePolicy(
  key: PolicyKey,
  orgName: string,
  cloudEnvironment: string,
  securityLead: string,
  today = '2026-12-23'
): PolicyDraft {
  const meta = POLICY_META[key];
  const templates: Record<PolicyKey, string> = {
    'information-security': `# ${meta.title}

**Organization:** ${orgName}  
**Document Owner:** ${securityLead}  
**Version:** 1.0 (Draft — requires human review and executive sign-off)  
**Last Updated:** ${today}  
**Related SOC 2 Criteria:** ${meta.criteria}

## 1. Purpose
This policy establishes the overarching information security framework for ${orgName} to protect customer data, cloud infrastructure (${cloudEnvironment}), and corporate assets against unauthorized access, disruption, or disclosure.

## 2. Scope
Applies to all employees, contractors, temporary personnel, production cloud environments, endpoints, and third-party services handling ${orgName} data.

## 3. Roles and Responsibilities
- **Executive Management:** Reviews security posture semi-annually and approves policy revisions.
- **Security Lead (${securityLead}):** Maintains security controls, risk register, and readiness reviews.
- **All Personnel:** Complete annual security awareness training and acknowledge this policy upon onboarding.

## 4. Risk Management
Security risks are logged in the Risk Register, scored using Likelihood × Impact (1–25), and assigned owners with target remediation dates.

## 5. Review Cadence
This policy is reviewed annually or following material infrastructure or regulatory changes.

> *Disclaimer: This draft template supports internal SOC 2 readiness preparation and does not constitute legal advice or certification.*`,

    'access-control': `# ${meta.title}

**Organization:** ${orgName}  
**Document Owner:** ${securityLead}  
**Version:** 1.0 (Draft — requires human review)  
**Last Updated:** ${today}  
**Related SOC 2 Criteria:** ${meta.criteria}

## 1. Purpose
Ensure logical access to ${orgName} systems and ${cloudEnvironment} infrastructure follows least-privilege and need-to-know principles.

## 2. Authentication Standards
- Multi-Factor Authentication (MFA) is mandatory for SSO, cloud consoles, source control, VPN, and production databases.
- Shared administrative accounts are prohibited unless break-glass logging and vaulting are enabled.
- Sessions automatically lock after 15 minutes of inactivity on corporate endpoints.

## 3. Provisioning & Deprovisioning
- Access requests require manager and system owner approval tracked in ticketing.
- Terminated personnel have SSO and critical production credentials revoked within 24 hours (immediately for involuntary terminations).

## 4. Periodic Access Reviews
Quarterly user access reviews are conducted across production ${cloudEnvironment} IAM, GitHub/GitLab repositories, and key SaaS platforms. Discrepancies are remediated within 5 business days.`,

    'incident-response': `# ${meta.title}

**Organization:** ${orgName}  
**Document Owner:** ${securityLead}  
**Version:** 1.0 (Draft — requires human review)  
**Last Updated:** ${today}  
**Related SOC 2 Criteria:** ${meta.criteria}

## 1. Objective
Establish repeatable procedures to detect, triage, contain, eradicate, recover from, and report security incidents affecting ${orgName}.

## 2. Severity Classification
- **SEV-1 (Critical):** Active data breach, ransomware, or production outage impacting all customers. Response SLA: 15 minutes.
- **SEV-2 (High):** Unauthorized access attempt with partial exposure or degraded core service. Response SLA: 1 hour.
- **SEV-3 (Medium):** Isolated policy violation or contained vulnerability. Response SLA: 24 hours.

## 3. Lifecycle Phases
1. Detection & Alert Triage (SIEM / Cloud monitoring alerts)
2. Containment & Evidence Preservation (Immutable snapshots and logs)
3. Eradication & Recovery (Credential rotation, clean rebuilds)
4. Post-Incident Review (Blameless RCA completed within 5 business days)

## 4. Testing
Annual tabletop exercises validate roles, escalation trees, and communication templates.`,

    'change-management': `# ${meta.title}

**Organization:** ${orgName}  
**Document Owner:** ${securityLead}  
**Version:** 1.0 (Draft — requires human review)  
**Last Updated:** ${today}  
**Related SOC 2 Criteria:** ${meta.criteria}

## 1. Purpose
Protect production integrity across ${cloudEnvironment} by ensuring infrastructure and application changes are authorized, tested, and traceable.

## 2. Standard Changes
- All production code changes require pull requests linked to tracked issues.
- Minimum one independent peer approval (non-author) before merge.
- Automated CI checks (build, unit tests, static analysis) must pass prior to deployment.
- Direct pushes to protected \`main\` branches are disabled.

## 3. Emergency Changes
Emergency hotfixes may expedite approval with retrospective engineering lead sign-off logged within 48 hours.

## 4. Rollback & Segregation of Duties
Every production deployment must document rollback steps. Production deployment pipelines are separated from developer workstations.`,

    'vendor-management': `# ${meta.title}

**Organization:** ${orgName}  
**Document Owner:** ${securityLead}  
**Version:** 1.0 (Draft — requires human review)  
**Last Updated:** ${today}  
**Related SOC 2 Criteria:** ${meta.criteria}

## 1. Purpose
Manage cybersecurity, availability, and privacy risks introduced by third-party SaaS vendors and subprocessors supporting ${orgName}.

## 2. Vendor Risk Tiering
- **Tier 1 (Critical):** Hosts customer data or provides core infrastructure (${cloudEnvironment}).
- **Tier 2 (Moderate):** Processes internal operational data without production access.
- **Tier 3 (Low):** Non-sensitive productivity tools.

## 3. Due Diligence Requirements
Tier 1 vendors undergo onboarding security review including collection of current SOC 2 Type II or ISO 27001 reports, DPA execution, and subprocessor review.

## 4. Ongoing Monitoring
Annual reassessment of Tier 1 vendors including SOC 2 bridge letter verification when report periods lag.`,

    'backup-dr': `# ${meta.title}

**Organization:** ${orgName}  
**Document Owner:** ${securityLead}  
**Version:** 1.0 (Draft — requires human review)  
**Last Updated:** ${today}  
**Related SOC 2 Criteria:** ${meta.criteria}

## 1. Purpose
Ensure resilience and timely recovery of critical customer data and production systems hosted on ${cloudEnvironment}.

## 2. Recovery Objectives
- **Target RPO (Recovery Point Objective):** 1 hour for primary production databases.
- **Target RTO (Recovery Time Objective):** 4 hours for core customer-facing services.

## 3. Backup Controls
- Automated daily encrypted snapshots (AES-256) replicated across isolated availability zones/regions.
- Backup retention: minimum 30 days daily, 12 months monthly snapshots.
- Backup deletion permissions restricted to break-glass infrastructure admins.

## 4. Restoration Testing
Full restoration drills to isolated staging environments are executed semi-annually, with documented timestamps, integrity checksums, and lessons learned.`,
  };

  return {
    key,
    title: meta.title,
    version: '1.0',
    owner: securityLead,
    status: 'Draft',
    lastUpdated: today,
    content: templates[key],
    source: 'Template',
  };
}

export function createInitialState(): AppState {
  const orgName = 'Northstar Cloud Systems';
  const cloudEnvironment = 'AWS & Kubernetes (ap-southeast-1)';
  const securityLead = 'Kenji Takahashi';

  const policyKeys = Object.keys(POLICY_META) as PolicyKey[];
  const policies = policyKeys.reduce((acc, key) => {
    acc[key] = buildTemplatePolicy(key, orgName, cloudEnvironment, securityLead, '2026-12-18');
    return acc;
  }, {} as Record<PolicyKey, PolicyDraft>);

  return {
    profile: {
      name: orgName,
      industry: 'B2B Cloud Infrastructure & SaaS',
      cloudEnvironment,
      framework: 'SOC 2 Type II',
      securityLead,
      auditTargetDate: '2027-03-15',
      applicableCategories: [
        'Security',
        'Availability',
        'Processing Integrity',
        'Confidentiality',
      ],
      observationWindowMonths: 6,
    },
    theme: 'dark',
    controls: [
      {
        id: 'CC1.1',
        name: 'Information Security Governance & Ethics',
        category: 'Security',
        description:
          'Management maintains a signed Code of Conduct and security charter reviewed annually by executive leadership.',
        owner: 'Kenji Takahashi',
        priority: 'High',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-11-28',
        criteriaRef: 'CC1.1',
      },
      {
        id: 'CC2.2',
        name: 'Security Awareness Training',
        category: 'Security',
        description:
          'All employees and contractors complete annual security awareness and phishing simulation training within 30 days of hire.',
        owner: 'Maya Lin',
        priority: 'Medium',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Expiring Soon',
        lastReviewed: '2026-11-12',
        criteriaRef: 'CC2.2',
      },
      {
        id: 'CC3.2',
        name: 'Annual Risk Assessment',
        category: 'Security',
        description:
          'Formal likelihood-by-impact risk assessment covering cloud architecture, vendors, fraud, and emerging threats.',
        owner: 'Kenji Takahashi',
        priority: 'Critical',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-04',
        criteriaRef: 'CC3.2',
      },
      {
        id: 'CC5.2',
        name: 'Endpoint Encryption & MDM',
        category: 'Security',
        description:
          'All corporate laptops are enrolled in MDM with enforced full-disk encryption, OS auto-patching, and screen lock.',
        owner: 'David Park',
        priority: 'Critical',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-10',
        criteriaRef: 'CC5.2',
      },
      {
        id: 'CC6.1',
        name: 'Logical Access & Mandatory MFA',
        category: 'Security',
        description:
          'Identity provider SSO with phishing-resistant MFA enforced for AWS, Kubernetes, GitHub, and production databases.',
        owner: 'David Park',
        priority: 'Critical',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-14',
        criteriaRef: 'CC6.1',
      },
      {
        id: 'CC6.2',
        name: 'Quarterly User Access Reviews',
        category: 'Security',
        description:
          'Formal quarterly review and manager sign-off of privileged IAM roles, database credentials, and GitHub org members.',
        owner: 'David Park',
        priority: 'Critical',
        implementationStatus: 'In Progress',
        evidenceStatus: 'Pending Review',
        lastReviewed: '2026-11-20',
        criteriaRef: 'CC6.2',
      },
      {
        id: 'CC6.3',
        name: 'Timely Employee Offboarding',
        category: 'Security',
        description:
          'Automated identity revocation checklist ensuring departed staff lose SSO, VPN, and repo access within 24 hours.',
        owner: 'Maya Lin',
        priority: 'Critical',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-02',
        criteriaRef: 'CC6.3',
      },
      {
        id: 'CC6.6',
        name: 'Network Segmentation & WAF',
        category: 'Security',
        description:
          'Production VPCs isolate data subnets from public ingress using security groups, WAF rules, and TLS 1.3.',
        owner: 'Narin S.',
        priority: 'High',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-06',
        criteriaRef: 'CC6.6',
      },
      {
        id: 'CC7.1',
        name: 'Vulnerability Scanning & Patch SLAs',
        category: 'Security',
        description:
          'Automated container and dependency scanning with 7-day remediation SLA for Critical CVEs and 30 days for High.',
        owner: 'Narin S.',
        priority: 'Critical',
        implementationStatus: 'Needs Review',
        evidenceStatus: 'Expired',
        lastReviewed: '2026-11-05',
        criteriaRef: 'CC7.1',
      },
      {
        id: 'CC7.2',
        name: 'Centralized SIEM & Audit Logging',
        category: 'Security',
        description:
          'CloudTrail, Kubernetes audit logs, and application logs retained in immutable WORM storage for 365 days.',
        owner: 'Narin S.',
        priority: 'High',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-11',
        criteriaRef: 'CC7.2',
      },
      {
        id: 'CC7.4',
        name: 'Incident Response Tabletop Exercise',
        category: 'Security',
        description:
          'Annual simulated breach exercise testing escalation paths, legal communications, and containment playbooks.',
        owner: 'Kenji Takahashi',
        priority: 'High',
        implementationStatus: 'Not Started',
        evidenceStatus: 'Missing',
        lastReviewed: '2026-10-15',
        criteriaRef: 'CC7.4',
      },
      {
        id: 'CC8.1',
        name: 'Change Management & PR Approvals',
        category: 'Security',
        description:
          'Protected production branches enforcing independent peer review, passing CI unit tests, and automated deployment logs.',
        owner: 'Alex Rivera',
        priority: 'Critical',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-16',
        criteriaRef: 'CC8.1',
      },
      {
        id: 'CC9.2',
        name: 'Critical Vendor SOC 2 Reviews',
        category: 'Security',
        description:
          'Annual due diligence of Tier 1 subprocessors including SOC 2 Type II report review and bridge letter tracking.',
        owner: 'Maya Lin',
        priority: 'High',
        implementationStatus: 'In Progress',
        evidenceStatus: 'Missing',
        lastReviewed: '2026-11-18',
        criteriaRef: 'CC9.2',
      },
      {
        id: 'A1.1',
        name: 'Capacity Monitoring & Autoscaling',
        category: 'Availability',
        description:
          'Continuous CPU, memory, and latency telemetry with automated HPA/Cluster scaling and pager thresholds.',
        owner: 'Narin S.',
        priority: 'High',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-09',
        criteriaRef: 'A1.1',
      },
      {
        id: 'A1.2',
        name: 'Encrypted Multi-Region Backups',
        category: 'Availability',
        description:
          'Automated daily RDS and object storage snapshots encrypted with KMS and replicated across secondary region.',
        owner: 'Narin S.',
        priority: 'Critical',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-08',
        criteriaRef: 'A1.2',
      },
      {
        id: 'A1.3',
        name: 'Disaster Recovery Restore Drill',
        category: 'Availability',
        description:
          'Semi-annual test restoring production backups into isolated staging accounts measuring actual RPO/RTO.',
        owner: 'Alex Rivera',
        priority: 'Critical',
        implementationStatus: 'In Progress',
        evidenceStatus: 'Pending Review',
        lastReviewed: '2026-10-30',
        criteriaRef: 'A1.3',
      },
      {
        id: 'PI1.2',
        name: 'Automated Input Validation & Schema Checks',
        category: 'Processing Integrity',
        description:
          'API gateway and microservice layers validate payload schemas, checksums, and idempotency keys prior to persistence.',
        owner: 'Alex Rivera',
        priority: 'High',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-01',
        criteriaRef: 'PI1.2',
      },
      {
        id: 'PI1.4',
        name: 'Batch Job Reconciliation & Alerting',
        category: 'Processing Integrity',
        description:
          'Nightly billing and telemetry pipelines compare source/destination counts and raise alerts on mismatch.',
        owner: 'Alex Rivera',
        priority: 'Medium',
        implementationStatus: 'Not Started',
        evidenceStatus: 'Missing',
        lastReviewed: '2026-10-20',
        criteriaRef: 'PI1.4',
      },
      {
        id: 'C1.1',
        name: 'Data Classification & Encryption at Rest',
        category: 'Confidentiality',
        description:
          'Confidential customer assets tagged in data catalog and encrypted with AES-256 KMS keys with annual rotation.',
        owner: 'Kenji Takahashi',
        priority: 'Critical',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
        lastReviewed: '2026-12-12',
        criteriaRef: 'C1.1',
      },
      {
        id: 'C1.2',
        name: 'Secure Data Disposal & Retention',
        category: 'Confidentiality',
        description:
          'Automated lifecycle policies purge expired customer logs and staging snapshots within contracted retention limits.',
        owner: 'David Park',
        priority: 'Medium',
        implementationStatus: 'Needs Review',
        evidenceStatus: 'Pending Review',
        lastReviewed: '2026-11-19',
        criteriaRef: 'C1.2',
      },
      {
        id: 'P1.1',
        name: 'Privacy Notice & Consent Logging',
        category: 'Privacy',
        description:
          'Public privacy notice aligned with data processing practices and timestamped customer consent records.',
        owner: 'Maya Lin',
        priority: 'Medium',
        implementationStatus: 'In Progress',
        evidenceStatus: 'Pending Review',
        lastReviewed: '2026-11-25',
        criteriaRef: 'P1.1',
      },
      {
        id: 'P4.2',
        name: 'Data Subject Deletion Workflow',
        category: 'Privacy',
        description:
          'Documented workflow fulfilling customer export/deletion requests within 30 days with audit confirmation.',
        owner: 'Maya Lin',
        priority: 'Medium',
        implementationStatus: 'Not Started',
        evidenceStatus: 'Missing',
        lastReviewed: '2026-10-12',
        criteriaRef: 'P4.2',
      },
    ],
    evidence: [
      {
        id: 'EV-201',
        title: 'AWS IAM MFA Enforcement Export',
        owner: 'David Park',
        linkedControlIds: ['CC6.1'],
        collectionDate: '2026-12-14',
        expirationDate: '2027-03-14',
        reviewStatus: 'Approved',
        fileName: 'aws-iam-mfa-report-2026-q4.csv',
        fileType: 'CSV',
        fileSizeKb: 184,
        notes: 'Demo metadata: 100% of active IAM console users enforced with WebAuthn MFA.',
      },
      {
        id: 'EV-202',
        title: 'MDM Disk Encryption Compliance Fleet Dump',
        owner: 'David Park',
        linkedControlIds: ['CC5.2'],
        collectionDate: '2026-12-10',
        expirationDate: '2027-03-10',
        reviewStatus: 'Approved',
        fileName: 'mdm-fleet-encryption-dec2026.pdf',
        fileType: 'PDF',
        fileSizeKb: 412,
        notes: 'Demo metadata: 87/87 corporate endpoints verified encrypted.',
      },
      {
        id: 'EV-203',
        title: 'Q4 Privileged Access Review Worksheet',
        owner: 'David Park',
        linkedControlIds: ['CC6.2'],
        collectionDate: '2026-12-18',
        expirationDate: '2027-01-15',
        reviewStatus: 'Pending Review',
        fileName: 'q4-access-review-draft.xlsx',
        fileType: 'XLSX',
        fileSizeKb: 326,
        notes: 'Awaiting engineering director sign-off on 3 database read-only roles.',
      },
      {
        id: 'EV-204',
        title: 'Annual Security Awareness Completion Log',
        owner: 'Maya Lin',
        linkedControlIds: ['CC2.2'],
        collectionDate: '2026-01-10',
        expirationDate: '2027-01-08',
        reviewStatus: 'Approved',
        fileName: 'security-training-2026.csv',
        fileType: 'CSV',
        fileSizeKb: 96,
        notes: 'Expiring within 30 days — schedule 2027 renewal campaign.',
      },
      {
        id: 'EV-205',
        title: 'Container Vulnerability Scan Summary',
        owner: 'Narin S.',
        linkedControlIds: ['CC7.1'],
        collectionDate: '2026-11-28',
        expirationDate: '2026-12-19',
        reviewStatus: 'Expired',
        fileName: 'trivy-cluster-scan-nov2026.json',
        fileType: 'JSON',
        fileSizeKb: 520,
        notes: 'Expired snapshot — upload refreshed December scan results after patching.',
      },
      {
        id: 'EV-206',
        title: 'GitHub Branch Protection & PR Sample Set',
        owner: 'Alex Rivera',
        linkedControlIds: ['CC8.1'],
        collectionDate: '2026-12-16',
        expirationDate: '2027-06-16',
        reviewStatus: 'Approved',
        fileName: 'github-pr-audit-sample-25.pdf',
        fileType: 'PDF',
        fileSizeKb: 1480,
        notes: '25 sampled production merges confirming peer review and CI pass.',
      },
      {
        id: 'EV-207',
        title: 'RDS Multi-Region Snapshot Policy Screenshot',
        owner: 'Narin S.',
        linkedControlIds: ['A1.2', 'C1.1'],
        collectionDate: '2026-12-08',
        expirationDate: '2027-06-08',
        reviewStatus: 'Approved',
        fileName: 'rds-kms-backup-config.png',
        fileType: 'PNG',
        fileSizeKb: 645,
        notes: 'Demonstrates KMS encryption and cross-region backup replication.',
      },
      {
        id: 'EV-208',
        title: 'DR Staging Restore Drill Report',
        owner: 'Alex Rivera',
        linkedControlIds: ['A1.3'],
        collectionDate: '2026-12-17',
        expirationDate: '2027-06-17',
        reviewStatus: 'Pending Review',
        fileName: 'dr-drill-summary-dec2026.pdf',
        fileType: 'PDF',
        fileSizeKb: 890,
        notes: 'Achieved RTO 2h 40m; awaiting final sign-off from Cloud Lead.',
      },
      {
        id: 'EV-209',
        title: 'Offboarding Ticket Sample (Q3-Q4)',
        owner: 'Maya Lin',
        linkedControlIds: ['CC6.3'],
        collectionDate: '2026-12-02',
        expirationDate: '2027-05-02',
        reviewStatus: 'Approved',
        fileName: 'offboarding-revocation-tickets.pdf',
        fileType: 'PDF',
        fileSizeKb: 310,
        notes: 'Sample confirms all 6 departed accounts revoked under 24 hours.',
      },
      {
        id: 'EV-210',
        title: 'Data Retention Lifecycle Policy Export',
        owner: 'David Park',
        linkedControlIds: ['C1.2'],
        collectionDate: '2026-12-15',
        expirationDate: '2027-03-15',
        reviewStatus: 'Pending Review',
        fileName: 's3-lifecycle-retention-rules.json',
        fileType: 'JSON',
        fileSizeKb: 42,
        notes: 'Needs review for legacy staging bucket exemption.',
      },
      {
        id: 'EV-211',
        title: 'Signed Information Security Charter & Ethics Log',
        owner: 'Kenji Takahashi',
        linkedControlIds: ['CC1.1'],
        collectionDate: '2026-11-28',
        expirationDate: '2027-11-28',
        reviewStatus: 'Approved',
        fileName: 'infosec-charter-signed-2026.pdf',
        fileType: 'PDF',
        fileSizeKb: 280,
        notes: 'Demo metadata: annual executive approval and employee acknowledgement summary.',
      },
      {
        id: 'EV-212',
        title: 'Annual Enterprise Risk Assessment Sign-Off',
        owner: 'Kenji Takahashi',
        linkedControlIds: ['CC3.2'],
        collectionDate: '2026-12-04',
        expirationDate: '2027-12-04',
        reviewStatus: 'Approved',
        fileName: 'risk-assessment-2026-final.pdf',
        fileType: 'PDF',
        fileSizeKb: 515,
        notes: 'Demo metadata: formal annual risk register review package.',
      },
      {
        id: 'EV-213',
        title: 'VPC Security Group & WAF Rule Export',
        owner: 'Narin S.',
        linkedControlIds: ['CC6.6'],
        collectionDate: '2026-12-06',
        expirationDate: '2027-06-06',
        reviewStatus: 'Approved',
        fileName: 'vpc-waf-baseline-dec2026.json',
        fileType: 'JSON',
        fileSizeKb: 138,
        notes: 'Demo metadata: network isolation rules and TLS 1.3 ingress verification.',
      },
      {
        id: 'EV-214',
        title: 'SIEM Immutable Log Retention Configuration',
        owner: 'Narin S.',
        linkedControlIds: ['CC7.2'],
        collectionDate: '2026-12-11',
        expirationDate: '2027-06-11',
        reviewStatus: 'Approved',
        fileName: 'siem-worm-retention-config.pdf',
        fileType: 'PDF',
        fileSizeKb: 224,
        notes: 'Demo metadata: 365-day object-lock retention verified for CloudTrail and K8s logs.',
      },
      {
        id: 'EV-215',
        title: 'Kubernetes HPA & Capacity Alerting Dashboard Export',
        owner: 'Narin S.',
        linkedControlIds: ['A1.1'],
        collectionDate: '2026-12-09',
        expirationDate: '2027-06-09',
        reviewStatus: 'Approved',
        fileName: 'k8s-hpa-alerting-dec2026.png',
        fileType: 'PNG',
        fileSizeKb: 390,
        notes: 'Demo metadata: autoscaling policy and pager threshold snapshot.',
      },
      {
        id: 'EV-216',
        title: 'API Schema Validation CI Test Report',
        owner: 'Alex Rivera',
        linkedControlIds: ['PI1.2'],
        collectionDate: '2026-12-01',
        expirationDate: '2027-06-01',
        reviewStatus: 'Approved',
        fileName: 'api-schema-validation-ci.pdf',
        fileType: 'PDF',
        fileSizeKb: 164,
        notes: 'Demo metadata: automated contract validation test summary.',
      },
      {
        id: 'EV-217',
        title: 'Privacy Notice & Consent Audit Draft',
        owner: 'Maya Lin',
        linkedControlIds: ['P1.1'],
        collectionDate: '2026-11-25',
        expirationDate: '2027-05-25',
        reviewStatus: 'Pending Review',
        fileName: 'privacy-notice-review-draft.pdf',
        fileType: 'PDF',
        fileSizeKb: 205,
        notes: 'Demo metadata: awaiting legal sign-off on updated consent copy.',
      },
    ],
    risks: [
      {
        id: 'RSK-101',
        title: 'Overdue High/Critical Container CVEs',
        description:
          'Several non-core Kubernetes base images exceed the 30-day patch SLA following recent upstream OpenSSL advisories.',
        category: 'Security',
        likelihood: 4,
        impact: 5,
        owner: 'Narin S.',
        mitigationPlan:
          'Rebuild base images on pinned Alpine minimal releases and enable automated weekly PR patching.',
        dueDate: '2027-01-10',
        status: 'Open',
        linkedControlId: 'CC7.1',
      },
      {
        id: 'RSK-102',
        title: 'Untested Incident Response Playbook',
        description:
          'No formal incident response tabletop exercise has been completed in the past 12 months.',
        category: 'Security',
        likelihood: 3,
        impact: 5,
        owner: 'Kenji Takahashi',
        mitigationPlan:
          'Conduct 2-hour cross-functional breach simulation and document lessons learned before audit fieldwork.',
        dueDate: '2027-01-25',
        status: 'Open',
        linkedControlId: 'CC7.4',
      },
      {
        id: 'RSK-103',
        title: 'Missing Tier-1 Vendor Bridge Letters',
        description:
          'Three critical SaaS subprocessors have SOC 2 Type II reports expiring before our observation window closes.',
        category: 'Security',
        likelihood: 4,
        impact: 4,
        owner: 'Maya Lin',
        mitigationPlan:
          'Request updated reports and signed bridge letters via vendor security portals.',
        dueDate: '2027-01-31',
        status: 'Mitigating',
        linkedControlId: 'CC9.2',
      },
      {
        id: 'RSK-104',
        title: 'Incomplete Q4 Access Review Sign-Off',
        description:
          'Three database read-only service accounts lack documented manager recertification for Q4.',
        category: 'Security',
        likelihood: 3,
        impact: 4,
        owner: 'David Park',
        mitigationPlan:
          'Complete owner verification and convert static read credentials to short-lived IAM tokens.',
        dueDate: '2027-01-12',
        status: 'Mitigating',
        linkedControlId: 'CC6.2',
      },
      {
        id: 'RSK-105',
        title: 'DR Failover Documentation Lag',
        description:
          'Recent staging restore drill succeeded but runbook screenshots and checksum validation await approval.',
        category: 'Availability',
        likelihood: 2,
        impact: 5,
        owner: 'Alex Rivera',
        mitigationPlan:
          'Finalize DR drill PDF report with exact RPO/RTO metrics and store in Evidence Vault.',
        dueDate: '2027-01-18',
        status: 'Mitigating',
        linkedControlId: 'A1.3',
      },
      {
        id: 'RSK-106',
        title: 'Unreconciled Nightly Pipeline Drops',
        description:
          'No automated row-count reconciliation detects silent failures in nightly billing aggregation jobs.',
        category: 'Processing Integrity',
        likelihood: 3,
        impact: 3,
        owner: 'Alex Rivera',
        mitigationPlan:
          'Add dead-letter queue alarms and daily source-to-sink reconciliation check.',
        dueDate: '2027-02-05',
        status: 'Open',
        linkedControlId: 'PI1.4',
      },
      {
        id: 'RSK-107',
        title: 'Legacy Staging Bucket Retention Exception',
        description:
          'One legacy staging S3 bucket holds anonymized fixtures beyond standard 90-day lifecycle purge rules.',
        category: 'Confidentiality',
        likelihood: 2,
        impact: 3,
        owner: 'David Park',
        mitigationPlan:
          'Verify dataset contains zero customer PII and attach S3 lifecycle auto-expiration rule.',
        dueDate: '2027-01-22',
        status: 'Open',
        linkedControlId: 'C1.2',
      },
      {
        id: 'RSK-108',
        title: 'Outdated Contractor NDA Templates',
        description:
          'Two independent contractors signed prior 2024 NDA language missing updated confidentiality clauses.',
        category: 'Confidentiality',
        likelihood: 1,
        impact: 4,
        owner: 'Maya Lin',
        mitigationPlan: 'Re-execute 2026 standard NDA addendum via e-signature platform.',
        dueDate: '2027-02-15',
        status: 'Accepted',
      },
    ],
    tasks: [
      {
        id: 'TSK-01',
        title: 'Finalize SOC 2 Type II Scoping Memo',
        phase: 'Scoping & Baseline',
        owner: 'Kenji Takahashi',
        dueDate: '2026-11-15',
        status: 'Completed',
        description: 'Confirm in-scope AWS accounts, Kubernetes clusters, and Trust Services categories.',
      },
      {
        id: 'TSK-02',
        title: 'Refresh Container Vulnerability Scan Evidence',
        phase: 'Control Remediation',
        owner: 'Narin S.',
        dueDate: '2026-12-20',
        status: 'In Progress',
        description: 'Re-run cluster image scan after upgrading vulnerable Alpine base layers.',
      },
      {
        id: 'TSK-03',
        title: 'Complete Q4 Privileged Access Review Sign-off',
        phase: 'Evidence Collection',
        owner: 'David Park',
        dueDate: '2027-01-08',
        status: 'In Progress',
        description: 'Collect engineering director sign-off on database read-only roles and IAM admins.',
      },
      {
        id: 'TSK-04',
        title: 'Run Annual Incident Response Tabletop',
        phase: 'Control Remediation',
        owner: 'Kenji Takahashi',
        dueDate: '2027-01-22',
        status: 'Not Started',
        description: 'Simulate ransomware credential leak scenario with Security, Eng, and Legal.',
      },
      {
        id: 'TSK-05',
        title: 'Collect Tier-1 Subprocessor SOC 2 & Bridge Letters',
        phase: 'Evidence Collection',
        owner: 'Maya Lin',
        dueDate: '2027-01-30',
        status: 'In Progress',
        description: 'Verify current audit opinions and complementary user entity controls.',
      },
      {
        id: 'TSK-06',
        title: 'Launch 2027 Security Awareness Renewal',
        phase: 'Evidence Collection',
        owner: 'Maya Lin',
        dueDate: '2027-01-05',
        status: 'Not Started',
        description: 'Assign annual training modules before EV-204 expires on Jan 8, 2027.',
      },
      {
        id: 'TSK-07',
        title: 'Internal Pre-Audit Readiness Walkthrough',
        phase: 'Readiness Review',
        owner: 'Kenji Takahashi',
        dueDate: '2027-02-20',
        status: 'Not Started',
        description: 'Dry-run walkthrough of sampled evidence packages across all 4 applicable categories.',
      },
      {
        id: 'TSK-08',
        title: 'External Auditor Fieldwork Kickoff',
        phase: 'Fieldwork',
        owner: 'Kenji Takahashi',
        dueDate: '2027-03-15',
        status: 'Not Started',
        description: 'Grant read-only auditor portal access to approved evidence package.',
      },
    ],
    gaps: [
      {
        id: 'GAP-01',
        title: 'Missing Incident Response Tabletop Evidence (CC7.4)',
        severity: 'High',
        category: 'Security',
        linkedControlId: 'CC7.4',
        issueSummary:
          'Control CC7.4 is marked Not Started with missing evidence for annual breach simulation.',
        potentialRisk:
          'External auditors commonly note an exception when incident response plans lack documented testing within the observation window.',
        remediationSteps: [
          'Schedule a 90-minute tabletop exercise covering cloud credential compromise.',
          'Assign scribe to record timestamps, escalation actions, and gaps identified.',
          'Upload signed after-action report and action-item tracker to Evidence Vault.',
        ],
        suggestedOwner: 'Kenji Takahashi',
        targetDays: 21,
        status: 'Draft',
        source: 'Demo Simulation',
        createdAt: '2026-12-20T09:15:00Z',
      },
      {
        id: 'GAP-02',
        title: 'Expired Vulnerability Scan Snapshot (CC7.1)',
        severity: 'Critical',
        category: 'Security',
        linkedControlId: 'CC7.1',
        issueSummary:
          'Linked evidence EV-205 expired on Dec 19, 2026 and several container CVEs remain open past SLA.',
        potentialRisk:
          'Unpatched high-severity CVEs paired with stale scan records create both operational exposure and an audit sampling deficiency.',
        remediationSteps: [
          'Rebuild affected Kubernetes base images and verify zero Critical CVEs remain.',
          'Export fresh CI/cluster scan JSON with date stamp and commit hash.',
          'Replace expired artifact EV-205 and mark CC7.1 as Implemented after peer review.',
        ],
        suggestedOwner: 'Narin S.',
        targetDays: 10,
        status: 'Draft',
        source: 'Demo Simulation',
        createdAt: '2026-12-21T14:30:00Z',
      },
      {
        id: 'GAP-03',
        title: 'Pending Vendor SOC 2 Reviews (CC9.2)',
        severity: 'High',
        category: 'Security',
        linkedControlId: 'CC9.2',
        issueSummary:
          'Control CC9.2 is In Progress with no uploaded third-party SOC 2 reports or bridge letters.',
        potentialRisk:
          'Inability to demonstrate vendor risk monitoring leaves supply-chain exposure undocumented.',
        remediationSteps: [
          'Maintain inventory of Tier-1 subprocessors processing production data.',
          'Collect current SOC 2 Type II reports and review Complementary User Entity Controls.',
          'Document management acceptance or remediation for vendor exceptions.',
        ],
        suggestedOwner: 'Maya Lin',
        targetDays: 30,
        status: 'Draft',
        source: 'Demo Simulation',
        createdAt: '2026-12-22T11:05:00Z',
      },
    ],
    policies,
    activity: [
      {
        id: 'ACT-1',
        timestamp: '2026-12-23T14:20:00Z',
        actor: 'David Park',
        action: 'uploaded draft evidence',
        target: 'Q4 Privileged Access Review Worksheet',
        area: 'Evidence',
      },
      {
        id: 'ACT-2',
        timestamp: '2026-12-22T11:05:00Z',
        actor: 'Aegis Simulation',
        action: 'flagged draft compliance gap',
        target: 'CC9.2 Vendor SOC 2 Reviews',
        area: 'AI Analysis',
      },
      {
        id: 'ACT-3',
        timestamp: '2026-12-21T16:40:00Z',
        actor: 'Alex Rivera',
        action: 'completed backup verification for',
        target: 'DR Staging Restore Drill Report',
        area: 'Evidence',
      },
      {
        id: 'ACT-4',
        timestamp: '2026-12-18T10:15:00Z',
        actor: 'Kenji Takahashi',
        action: 'updated policy draft',
        target: 'Access Control Policy v1.0',
        area: 'Policies',
      },
      {
        id: 'ACT-5',
        timestamp: '2026-12-16T08:50:00Z',
        actor: 'Narin S.',
        action: 'opened risk mitigation item',
        target: 'RSK-101 Overdue Container CVEs',
        area: 'Risks',
      },
    ],
    readinessHistory: [
      { month: 'Jul', score: 42, evidenceCoverage: 28, periodKey: '2026-07', recordedAt: '2026-07-31T23:59:00Z' },
      { month: 'Aug', score: 51, evidenceCoverage: 36, periodKey: '2026-08', recordedAt: '2026-08-31T23:59:00Z' },
      { month: 'Sep', score: 58, evidenceCoverage: 45, periodKey: '2026-09', recordedAt: '2026-09-30T23:59:00Z' },
      { month: 'Oct', score: 66, evidenceCoverage: 52, periodKey: '2026-10', recordedAt: '2026-10-31T23:59:00Z' },
      { month: 'Nov', score: 71, evidenceCoverage: 60, periodKey: '2026-11', recordedAt: '2026-11-30T23:59:00Z' },
      { month: 'Dec', score: 73, evidenceCoverage: 60, periodKey: '2026-12', recordedAt: '2026-12-23T14:20:00Z' },
    ],
  };
}
