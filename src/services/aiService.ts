import type {
  AiBackendStatus,
  AppState,
  CopilotMessage,
  GapFinding,
  PolicyKey,
  TrustCategory,
} from '../types/compliance';
import {
  calculateDashboardMetrics,
  calculateRiskScore,
  generateId,
  getEvidenceExpirationState,
  getRiskLevel,
} from '../utils/compliance';
import { buildTemplatePolicy, POLICY_META } from '../data/seedData';

const DEMO_STATUS: AiBackendStatus = {
  available: false,
  configured: false,
  mode: 'demo',
  model: 'Local Simulation',
  message: 'No backend AI endpoint detected (static demo mode). Simulated responses use live workspace data.',
};

function buildWorkspaceSnapshot(state: AppState): string {
  const metrics = calculateDashboardMetrics(
    state.profile,
    state.controls,
    state.evidence,
    state.risks,
    state.tasks
  );
  const gapControls = state.controls
    .filter(
      (c) =>
        state.profile.applicableCategories.includes(c.category) &&
        (c.implementationStatus !== 'Implemented' || c.evidenceStatus !== 'Verified')
    )
    .slice(0, 12)
    .map(
      (c) =>
        `- ${c.id} (${c.category}, ${c.priority}): ${c.name} | Impl=${c.implementationStatus}, Evidence=${c.evidenceStatus}, Owner=${c.owner}`
    )
    .join('\n');

  const topRisks = state.risks
    .filter((r) => r.status === 'Open' || r.status === 'Mitigating')
    .slice(0, 8)
    .map(
      (r) =>
        `- ${r.id} (Score ${calculateRiskScore(r.likelihood, r.impact)} ${getRiskLevel(
          calculateRiskScore(r.likelihood, r.impact)
        )}): ${r.title} | Status=${r.status}, Owner=${r.owner}`
    )
    .join('\n');

  return [
    `Org: ${state.profile.name} | Framework: ${state.profile.framework} | Target Audit: ${state.profile.auditTargetDate} (${metrics.daysUntilAudit}d)`,
    `Metrics: Readiness=${metrics.readinessScore}%, Controls=${metrics.implementedControls}/${metrics.totalControls} implemented, EvidenceCoverage=${metrics.evidenceCoveragePercent}%, PendingEvidence=${metrics.pendingEvidence}, ExpiringSoon=${metrics.expiringEvidenceCount}, Expired=${metrics.expiredEvidenceCount}, OpenRisks=${metrics.openRisks}, CriticalGaps=${metrics.criticalGaps}, OverdueTasks=${metrics.overdueTasks}`,
    `Controls needing attention:\n${gapControls || 'None'}`,
    `Active risks:\n${topRisks || 'None'}`,
  ].join('\n\n');
}

export async function fetchAiStatus(): Promise<AiBackendStatus> {
  try {
    const res = await fetch('/api/ai/status', { headers: { Accept: 'application/json' } });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return DEMO_STATUS;
    }
    const data = (await res.json()) as AiBackendStatus;
    return data;
  } catch {
    return DEMO_STATUS;
  }
}

function generateMockCopilotReply(question: string, state: AppState): string {
  const q = question.toLowerCase();
  const metrics = calculateDashboardMetrics(
    state.profile,
    state.controls,
    state.evidence,
    state.risks,
    state.tasks
  );
  const missingEvidenceControls = state.controls.filter(
    (c) =>
      state.profile.applicableCategories.includes(c.category) &&
      c.evidenceStatus === 'Missing'
  );
  const expiringEvidence = state.evidence.filter((e) => {
    const s = getEvidenceExpirationState(e);
    return s === 'Expired' || s === 'Expiring Soon';
  });
  const criticalRisks = state.risks
    .filter((r) => r.status === 'Open' || r.status === 'Mitigating')
    .sort((a, b) => calculateRiskScore(b.likelihood, b.impact) - calculateRiskScore(a.likelihood, a.impact))
    .slice(0, 3);

  if (q.includes('evidence') || q.includes('expir')) {
    const expList = expiringEvidence
      .map((e) => `- ${e.id}: ${e.title} (${getEvidenceExpirationState(e)}, expires ${e.expirationDate})`)
      .join('\n');
    const missList = missingEvidenceControls
      .slice(0, 4)
      .map((c) => `- ${c.id}: ${c.name} (${c.category}, owner ${c.owner})`)
      .join('\n');
    return `### Evidence Review Summary (Simulated Demo)\n\nEvidence coverage currently stands at **${metrics.evidenceCoveragePercent}%** across applicable Trust Services categories, with **${metrics.pendingEvidence}** item(s) awaiting review.\n\n**Expired / Expiring Soon:**\n${expList || '- No items currently flagged within 30 days.'}\n\n**Controls with Missing Evidence:**\n${missList || '- No applicable controls have missing evidence.'}\n\n*Draft guidance only — confirm completeness with your internal reviewer or independent auditor.*`;
  }

  if (q.includes('risk') || q.includes('priorit')) {
    const riskLines = criticalRisks
      .map(
        (r) =>
          `- **${r.id} (${getRiskLevel(calculateRiskScore(r.likelihood, r.impact))}, ${calculateRiskScore(
            r.likelihood,
            r.impact
          )}/25):** ${r.title} — Owner: ${r.owner}. Next step: ${r.mitigationPlan}`
      )
      .join('\n');
    return `### Top Open Risk Priorities (Simulated Demo)\n\nYou have **${metrics.openRisks}** active risks (${metrics.criticalRisks} Critical).\n\n${riskLines || '- No active risks logged.'}\n\nConsider verifying mitigation dates against your target audit date (${state.profile.auditTargetDate}).\n\n*Draft guidance only — risk acceptance requires formal management sign-off.*`;
  }

  if (q.includes('type i') || q.includes('type ii') || q.includes('concept') || q.includes('difference')) {
    return `### SOC 2 Type I vs. Type II (Simulated Demo)\n\n- **SOC 2 Type I** evaluates the *design* of security controls at a single point in time.\n- **SOC 2 Type II** evaluates both the *design* and *operating effectiveness* of those controls across an observation window (typically 3–12 months; currently configured as **${state.profile.observationWindowMonths} months** in your workspace).\n\nYour workspace tracks **${metrics.implementedControls}/${metrics.totalControls}** implemented controls toward your **${state.profile.framework}** readiness target.\n\n*Note: Readiness scores are internal planning metrics and do not represent official certification or audit approval.*`;
  }

  if (q.includes('policy') || q.includes('template')) {
    return `### Security Policy Recommendations (Simulated Demo)\n\nYou can generate and customize all 6 core policy drafts inside **Policy Generator**:\n- Information Security Policy (CC1.1–CC2.1)\n- Access Control Policy (CC6.1–CC6.3)\n- Incident Response Policy (CC7.3–CC7.5)\n- Change Management Policy (CC8.1)\n- Vendor Management Policy (CC9.2)\n- Backup and Disaster Recovery Policy (A1.2–A1.3)\n\nStart by reviewing policies mapped to controls with active gaps, then route drafts for executive sign-off.\n\n*AI-generated policy drafts require human and legal review before adoption.*`;
  }

  return `### Compliance Readiness Snapshot (Simulated Demo)\n\n- **Internal Readiness Score:** ${metrics.readinessScore}% (${metrics.implementedControls}/${metrics.totalControls} controls implemented)\n- **Evidence Coverage:** ${metrics.evidenceCoveragePercent}% verified (${metrics.expiringEvidenceCount} expiring soon, ${metrics.expiredEvidenceCount} expired)\n- **Open Risks & Gaps:** ${metrics.openRisks} open/mitigating risks, ${metrics.criticalGaps} critical control gaps\n- **Audit Timeline:** ${metrics.daysUntilAudit} days until ${state.profile.auditTargetDate} (${metrics.overdueTasks} overdue task(s))\n\n**Recommended immediate focus:**\n1. Refresh any expired evidence artifacts linked to critical controls.\n2. Assign owners and completion dates for controls marked Not Started.\n3. Run **AI Gap Analysis** to convert open deficiencies into tracked risks or timeline tasks.\n\n*Disclaimer: Simulated demo analysis based on sample workspace data. This tool does not certify compliance or guarantee audit passage.*`;
}

export async function askAegisCopilot(
  message: string,
  history: CopilotMessage[],
  state: AppState
): Promise<{ reply: string; source: 'Live Gemini' | 'Demo Simulation' }> {
  const contextSummary = buildWorkspaceSnapshot(state);
  try {
    const res = await fetch('/api/ai/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        contextSummary,
        history: history.map((m) => ({ role: m.role, content: m.content })),
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    // Static hosting (GitHub Pages) returns 404 HTML when no backend exists
    if (res.status === 404 && !contentType.includes('application/json')) {
      return { reply: generateMockCopilotReply(message, state), source: 'Demo Simulation' };
    }
    if (res.status === 503) {
      const payload = contentType.includes('application/json') ? await res.json() : {};
      if (payload?.code === 'AI_NOT_CONFIGURED') {
        return { reply: generateMockCopilotReply(message, state), source: 'Demo Simulation' };
      }
    }
    if (!res.ok) {
      const errData = contentType.includes('application/json')
        ? await res.json()
        : { error: `Request failed (${res.status})` };
      throw new Error(errData?.error || 'Failed to contact Aegis Copilot backend.');
    }

    const data = (await res.json()) as { reply: string; source?: 'Live Gemini' | 'Demo Simulation' };
    return { reply: data.reply, source: data.source || 'Live Gemini' };
  } catch (err) {
    // Distinguish network-level absence of backend (static deploy) from real API errors
    if (err instanceof TypeError) {
      return { reply: generateMockCopilotReply(message, state), source: 'Demo Simulation' };
    }
    throw err;
  }
}

function generateMockGapFindings(
  state: AppState,
  focusCategory: TrustCategory | 'All Applicable'
): GapFinding[] {
  const scoped = state.controls.filter((c) => {
    const inScope =
      focusCategory === 'All Applicable'
        ? state.profile.applicableCategories.includes(c.category)
        : c.category === focusCategory;
    return inScope && (c.implementationStatus !== 'Implemented' || c.evidenceStatus !== 'Verified');
  });

  if (scoped.length === 0) return [];

  return scoped.slice(0, 5).map((control) => {
    const severity =
      control.priority === 'Critical'
        ? 'Critical'
        : control.implementationStatus === 'Not Started'
        ? 'High'
        : control.evidenceStatus === 'Missing'
        ? 'High'
        : 'Medium';

    const issueSummary =
      control.evidenceStatus === 'Missing'
        ? `${control.id} (${control.name}) is currently "${control.implementationStatus}" with missing audit evidence.`
        : control.evidenceStatus === 'Expiring Soon'
        ? `${control.id} (${control.name}) has linked evidence approaching expiration and needs timely renewal.`
        : `${control.id} (${control.name}) is marked "${control.implementationStatus}" with evidence status "${control.evidenceStatus}".`;

    return {
      id: generateId('GAP'),
      title: `${control.id} — ${control.name}`,
      severity,
      category: control.category,
      linkedControlId: control.id,
      issueSummary,
      potentialRisk: `Incomplete execution or unverified artifacts for ${control.criteriaRef} could raise an exception during SOC 2 sampling and leave ${control.category.toLowerCase()} risk unmitigated.`,
      remediationSteps: [
        `Confirm control design owner (${control.owner}) and validate current operating procedures for ${control.criteriaRef}.`,
        'Capture timestamped evidence artifact metadata covering the current observation period.',
        'Schedule peer review in Evidence Vault and update control status upon verification.',
      ],
      suggestedOwner: control.owner,
      targetDays: severity === 'Critical' ? 14 : severity === 'High' ? 21 : 30,
      status: 'Draft',
      source: 'Demo Simulation',
      createdAt: new Date().toISOString(),
    };
  });
}

export async function runAiGapAnalysis(
  state: AppState,
  focusCategory: TrustCategory | 'All Applicable'
): Promise<{ findings: GapFinding[]; source: 'Live Gemini' | 'Demo Simulation' }> {
  const snapshot = buildWorkspaceSnapshot(state);
  try {
    const res = await fetch('/api/ai/gap-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ focusCategory, snapshot }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 && !contentType.includes('application/json')) {
      return { findings: generateMockGapFindings(state, focusCategory), source: 'Demo Simulation' };
    }
    if (res.status === 503) {
      const payload = contentType.includes('application/json') ? await res.json() : {};
      if (payload?.code === 'AI_NOT_CONFIGURED') {
        return { findings: generateMockGapFindings(state, focusCategory), source: 'Demo Simulation' };
      }
    }
    if (!res.ok) {
      const errData = contentType.includes('application/json')
        ? await res.json()
        : { error: `Request failed (${res.status})` };
      throw new Error(errData?.error || 'Gap analysis request failed.');
    }

    const data = (await res.json()) as { findings: Array<Partial<GapFinding>>; source?: 'Live Gemini' };
    const normalized: GapFinding[] = (data.findings || []).map((f) => ({
      id: generateId('GAP'),
      title: String(f.title || 'Untitled Gap Finding').slice(0, 140),
      severity:
        f.severity === 'Critical' || f.severity === 'High' || f.severity === 'Medium' || f.severity === 'Low'
          ? f.severity
          : 'Medium',
      category:
        f.category === 'Security' ||
        f.category === 'Availability' ||
        f.category === 'Processing Integrity' ||
        f.category === 'Confidentiality' ||
        f.category === 'Privacy'
          ? f.category
          : 'Security',
      linkedControlId: f.linkedControlId ? String(f.linkedControlId).slice(0, 20) : undefined,
      issueSummary: String(f.issueSummary || 'Requires review.').slice(0, 500),
      potentialRisk: String(f.potentialRisk || 'Potential control deficiency.').slice(0, 500),
      remediationSteps: Array.isArray(f.remediationSteps)
        ? f.remediationSteps.map((s) => String(s).slice(0, 260)).slice(0, 5)
        : ['Review control design and attach verified evidence.'],
      suggestedOwner: String(f.suggestedOwner || state.profile.securityLead).slice(0, 80),
      targetDays: typeof f.targetDays === 'number' && f.targetDays > 0 ? Math.min(180, Math.round(f.targetDays)) : 21,
      status: 'Draft',
      source: 'Live Gemini',
      createdAt: new Date().toISOString(),
    }));

    return { findings: normalized, source: 'Live Gemini' };
  } catch (err) {
    if (err instanceof TypeError) {
      return { findings: generateMockGapFindings(state, focusCategory), source: 'Demo Simulation' };
    }
    throw err;
  }
}

export async function generatePolicyDraft(
  policyKey: PolicyKey,
  state: AppState,
  extraContext: string
): Promise<{ content: string; source: 'Live Gemini' | 'Demo Simulation' }> {
  const meta = POLICY_META[policyKey];
  try {
    const res = await fetch('/api/ai/policy-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        policyKey,
        policyTitle: meta.title,
        orgName: state.profile.name,
        cloudEnvironment: state.profile.cloudEnvironment,
        securityLead: state.profile.securityLead,
        extraContext,
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 && !contentType.includes('application/json')) {
      const tpl = buildTemplatePolicy(
        policyKey,
        state.profile.name,
        state.profile.cloudEnvironment,
        state.profile.securityLead,
        new Date().toISOString().slice(0, 10)
      );
      const addendum = extraContext.trim()
        ? `\n\n## Organization-Specific Notes (Draft)\n${extraContext.trim()}`
        : '';
      return { content: `${tpl.content}${addendum}`, source: 'Demo Simulation' };
    }
    if (res.status === 503) {
      const payload = contentType.includes('application/json') ? await res.json() : {};
      if (payload?.code === 'AI_NOT_CONFIGURED') {
        const tpl = buildTemplatePolicy(
          policyKey,
          state.profile.name,
          state.profile.cloudEnvironment,
          state.profile.securityLead,
          new Date().toISOString().slice(0, 10)
        );
        const addendum = extraContext.trim()
          ? `\n\n## Organization-Specific Notes (Draft)\n${extraContext.trim()}`
          : '';
        return { content: `${tpl.content}${addendum}`, source: 'Demo Simulation' };
      }
    }
    if (!res.ok) {
      const errData = contentType.includes('application/json')
        ? await res.json()
        : { error: `Request failed (${res.status})` };
      throw new Error(errData?.error || 'Policy generation failed.');
    }

    const data = (await res.json()) as { content: string; source?: 'Live Gemini' };
    return { content: data.content, source: 'Live Gemini' };
  } catch (err) {
    if (err instanceof TypeError) {
      const tpl = buildTemplatePolicy(
        policyKey,
        state.profile.name,
        state.profile.cloudEnvironment,
        state.profile.securityLead,
        new Date().toISOString().slice(0, 10)
      );
      const addendum = extraContext.trim()
        ? `\n\n## Organization-Specific Notes (Draft)\n${extraContext.trim()}`
        : '';
      return { content: `${tpl.content}${addendum}`, source: 'Demo Simulation' };
    }
    throw err;
  }
}
