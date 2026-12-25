import {
  RCA_SCHEMA_VERSION,
  type IncidentRecord,
  type RcaGenerateRequest,
  type RcaGenerateResponse,
  type RcaReport,
  type SanitizedIncidentPayload,
} from '../types/rca';
import type { AppState } from '../types/compliance';
import { generateId, getEffectiveControls } from '../utils/compliance';
import {
  formatRcaMarkdown,
  sanitizeIncidentForRca,
  validateRcaGenerateResponse,
} from '../utils/rca';
import {
  buildApiUrl,
  buildHeaders,
  fetchWithTimeout,
  getApiBaseUrl,
  handleResponseOrFallback,
} from './aiService';

function addDaysIso(baseDate: string, days: number): string {
  const parsed = new Date(`${baseDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function buildSimulatedRcaResponse(
  sanitized: SanitizedIncidentPayload,
  defaultOwner: string,
  controlContext?: RcaGenerateRequest['controlContext']
): RcaGenerateResponse {
  const nowIso = new Date().toISOString();
  const baseDate = sanitized.detectedAt;
  const primaryControl = sanitized.linkedControlIds[0] || 'CC7.3';
  const secondaryControl = sanitized.linkedControlIds[1] || 'CC7.4';
  const gapControl = controlContext?.find(
    (c) => c.implementationStatus !== 'Implemented' || c.evidenceStatus !== 'Verified'
  );

  const report: RcaReport = {
    schemaVersion: RCA_SCHEMA_VERSION,
    id: generateId(`RCA-${sanitized.id.slice(-3)}`),
    incidentId: sanitized.id,
    summary: `[DEMO SIMULATION] Preliminary root cause analysis for ${sanitized.id} (${sanitized.severity}) impacting ${sanitized.affectedService}. Based strictly on sanitized metadata, this draft maps operational gaps to ${sanitized.linkedControlIds.join(', ') || 'CC7.3 / CC7.4'} for human review.`,
    primaryHypothesis: `Control execution or automated alerting drift around ${sanitized.affectedService} delayed detection/remediation, leaving ${primaryControl}${gapControl ? ` (currently ${gapControl.implementationStatus} / ${gapControl.evidenceStatus})` : ''} unable to prevent or close the exception within SLA.`,
    secondaryHypotheses: [
      `Incomplete ownership handoff or ticket escalation path slowed response after initial detection on ${sanitized.detectedAt}.`,
      `Evidence refresh cadence lagged behind infrastructure changes, reducing visibility into control effectiveness.`,
    ],
    confidence: sanitized.notesExcerpt.length > 40 ? 'Medium' : 'Low',
    soc2Criteria:
      sanitized.linkedControlIds.length > 0 ? sanitized.linkedControlIds : ['CC7.3', 'CC7.4'],
    timeline: [
      {
        id: 'EVT-1',
        timestamp: `${baseDate} 09:00 UTC`,
        phase: 'Detection',
        event: `Automated monitoring or review flagged "${sanitized.title}" on ${sanitized.affectedService}.`,
        evidenceRef: sanitized.id,
      },
      {
        id: 'EVT-2',
        timestamp: `${baseDate} 09:45 UTC`,
        phase: 'Triage',
        event: `Severity classified as ${sanitized.severity} (${sanitized.category}); mapped to controls ${sanitized.linkedControlIds.join(', ') || 'pending mapping'}.`,
      },
      {
        id: 'EVT-3',
        timestamp: sanitized.resolvedAt ? `${sanitized.resolvedAt} 14:00 UTC` : `${addDaysIso(baseDate, 1)} 14:00 UTC`,
        phase: sanitized.resolvedAt ? 'Recovery' : 'Containment',
        event: sanitized.resolvedAt
          ? `Containment and verification actions recorded; incident transitioned to ${sanitized.status}.`
          : `Containment in progress; permanent remediation and verification artifacts pending sign-off.`,
      },
      {
        id: 'EVT-4',
        timestamp: `${addDaysIso(baseDate, 3)} 10:00 UTC`,
        phase: 'Follow-up',
        event: 'Post-incident review scheduled to confirm corrective action owners and evidence refresh dates.',
      },
    ],
    fiveWhys: [
      {
        step: 1,
        question: `Why did ${sanitized.id} impact ${sanitized.affectedService}?`,
        answer: sanitized.summary.slice(0, 260),
        evidenceBasis: 'Sanitized incident summary metadata',
      },
      {
        step: 2,
        question: 'Why was the issue not prevented prior to detection?',
        answer: `Preventive gate or policy check tied to ${primaryControl} did not block the failing state automatically.`,
        evidenceBasis: gapControl
          ? `Control ${gapControl.id}: ${gapControl.implementationStatus} / ${gapControl.evidenceStatus}`
          : 'Control mapping metadata',
      },
      {
        step: 3,
        question: 'Why was remediation delayed past normal operating cadence?',
        answer: sanitized.notesExcerpt
          ? `Sanitized operational note indicates: "${sanitized.notesExcerpt.slice(0, 220)}"`
          : 'Secondary escalation ownership and SLA alert routing lacked automated enforcement.',
        evidenceBasis: sanitized.notesExcerpt ? 'Redacted notes excerpt' : 'Standard IR gap heuristic',
      },
      {
        step: 4,
        question: 'Why did monitoring not catch the process breakdown sooner?',
        answer: `Exception dashboards and evidence expiry reminders tied to ${secondaryControl} were not tightly linked to on-call alerts.`,
        evidenceBasis: 'Workspace control readiness metadata',
      },
      {
        step: 5,
        question: 'What systemic safeguard prevents recurrence?',
        answer: `Automate preventive CI/runtime validation, enforce SLA escalation timers, and require refreshed evidence approval for ${sanitized.linkedControlIds.join(', ') || 'affected controls'}.`,
        evidenceBasis: 'SOC 2 CC7.4 / CC8.1 continuous improvement guidance',
      },
    ],
    contributingFactors: [
      {
        id: 'CF-1',
        category: 'Technical',
        factor: `Insufficient automated guardrail or remediation workflow for ${sanitized.affectedService}.`,
        impact: 'Primary',
        linkedControlId: primaryControl,
      },
      {
        id: 'CF-2',
        category: 'Monitoring',
        factor: 'Alert routing lacked secondary escalation when primary SLA window elapsed.',
        impact: 'Secondary',
        linkedControlId: secondaryControl,
      },
      {
        id: 'CF-3',
        category: 'Process',
        factor: 'Post-change evidence verification was handled asynchronously rather than as a release gate.',
        impact: 'Latent',
        linkedControlId: gapControl?.id || primaryControl,
      },
    ],
    actionItems: [
      {
        id: 'ACT-1',
        title: `Remediate root condition in ${sanitized.affectedService}`,
        owner: defaultOwner,
        dueDate: addDaysIso(baseDate, sanitized.severity === 'SEV-1' ? 7 : 14),
        status: 'Open',
        verificationCriteria: `Automated check passes across ${sanitized.affectedService} and linked ticket is peer-reviewed.`,
        linkedControlId: primaryControl,
      },
      {
        id: 'ACT-2',
        title: `Add SLA breach escalation and runbook check for ${primaryControl}`,
        owner: defaultOwner,
        dueDate: addDaysIso(baseDate, 21),
        status: 'Open',
        verificationCriteria: 'Escalation alert fires in staging simulation and notifies both primary and backup owners.',
        linkedControlId: secondaryControl,
      },
      {
        id: 'ACT-3',
        title: 'Refresh and approve updated control evidence in Evidence Vault',
        owner: defaultOwner,
        dueDate: addDaysIso(baseDate, 30),
        status: 'Open',
        verificationCriteria: 'New unexpired evidence record approved; control effective evidence status shows Verified.',
        linkedControlId: primaryControl,
      },
    ],
    limitations: [
      'Generated locally by Demo Simulation from sanitized metadata only (no LLM reasoning or raw log forensics).',
      'Hypothesis confidence is bounded until validated against authoritative production logs and engineering review.',
      'Requires Incident Commander and Security Lead approval before sharing with external auditors.',
    ],
    source: 'Demo Simulation',
    model: 'Local Simulation',
    generatedAt: nowIso,
    updatedAt: nowIso,
    redactionSummary: sanitized.redactionStats,
  };

  return {
    report,
    markdown: formatRcaMarkdown(report, sanitized),
    source: 'Demo Simulation',
    model: 'Local Simulation',
  };
}

export async function generateIncidentRca(
  incident: IncidentRecord,
  appState: AppState
): Promise<RcaGenerateResponse> {
  // ALWAYS sanitize on client before either Demo Simulation or backend API call
  const sanitized = sanitizeIncidentForRca(incident);

  const effectiveControls = getEffectiveControls(appState.controls, appState.evidence);
  const controlContext = effectiveControls
    .filter((c) => sanitized.linkedControlIds.includes(c.id))
    .map((c) => ({
      id: c.id,
      category: c.category,
      implementationStatus: c.implementationStatus,
      evidenceStatus: c.evidenceStatus,
    }));

  const payload: RcaGenerateRequest = {
    incident: sanitized,
    controlContext,
    organizationContext: {
      framework: appState.profile.framework,
      cloudEnvironment: appState.profile.cloudEnvironment,
    },
  };

  const hasExternalBase = Boolean(getApiBaseUrl());

  try {
    const res = await fetchWithTimeout(buildApiUrl('/api/rca/generate'), {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify(payload),
    });

    const outcome = await handleResponseOrFallback(res, () =>
      buildSimulatedRcaResponse(sanitized, incident.owner || appState.profile.securityLead, controlContext)
    );
    if (outcome.data) return outcome.data;

    const validated = validateRcaGenerateResponse(outcome.json);
    if (!validated.ok) {
      throw new Error(`Invalid RCA response from backend: ${validated.error}`);
    }
    return validated.response;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out waiting for RCA backend response.');
    }
    // Only fall back to simulation on same-origin static hosting network absence
    if (!hasExternalBase && err instanceof TypeError) {
      return buildSimulatedRcaResponse(
        sanitized,
        incident.owner || appState.profile.securityLead,
        controlContext
      );
    }
    throw err;
  }
}
