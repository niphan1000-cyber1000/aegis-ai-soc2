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
  getEffectiveControls,
  getEvidenceExpirationState,
  getRiskLevel,
} from '../utils/compliance';
import { buildTemplatePolicy, POLICY_META } from '../data/seedData';

const CLIENT_TIMEOUT_MS = 30_000;

/**
 * Optional separately hosted backend base URL (e.g. https://api.example.com).
 * Leave empty for same-origin requests or static GitHub Pages Demo Simulation mode.
 */
export function getApiBaseUrl(): string {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL)
      : '';
  return raw.trim().replace(/\/+$/, '');
}

export function buildApiUrl(route: string): string {
  return `${getApiBaseUrl()}${route}`;
}

// Optional in-memory-only bearer token for authenticated external backends (never persisted)
let inMemoryAuthToken = '';

export function setSessionAuthToken(token: string): void {
  inMemoryAuthToken = token.trim();
}

export function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  return headers;
}

const DEMO_STATUS: AiBackendStatus = {
  available: false,
  configured: false,
  authRequired: false,
  mode: 'demo',
  model: 'Local Simulation',
  message:
    'No backend AI endpoint detected (static demo mode). Simulated responses use sanitized workspace metrics.',
};

/**
 * Builds a sanitized, privacy-safe summary for AI requests.
 * IMPORTANT: Never includes evidence file contents, file names, file sizes, or free-form evidence notes.
 */
export function buildWorkspaceSnapshot(state: AppState): string {
  const effectiveControls = getEffectiveControls(state.controls, state.evidence);
  const metrics = calculateDashboardMetrics(
    state.profile,
    state.controls,
    state.evidence,
    state.risks,
    state.tasks
  );
  const gapControls = effectiveControls
    .filter(
      (c) =>
        state.profile.applicableCategories.includes(c.category) &&
        (c.implementationStatus !== 'Implemented' || c.evidenceStatus !== 'Verified')
    )
    .slice(0, 12)
    .map(
      (c) =>
        `- ${c.id} (${c.category}, ${c.priority}): Impl=${c.implementationStatus}, EffectiveEvidence=${c.evidenceStatus}`
    )
    .join('\n');

  const topRisks = state.risks
    .filter((r) => r.status === 'Open' || r.status === 'Mitigating')
    .slice(0, 8)
    .map(
      (r) =>
        `- ${r.id} (Category=${r.category}, Score=${calculateRiskScore(r.likelihood, r.impact)} ${getRiskLevel(
          calculateRiskScore(r.likelihood, r.impact)
        )}, Status=${r.status})`
    )
    .join('\n');

  return [
    `Framework: ${state.profile.framework} | Target Audit: ${state.profile.auditTargetDate} (${metrics.daysUntilAudit}d)`,
    `Aggregate Metrics (internal planning estimate): Readiness=${metrics.readinessScore}%, Controls=${metrics.implementedControls}/${metrics.totalControls} implemented, VerifiedEvidenceCoverage=${metrics.evidenceCoveragePercent}%, PendingEvidenceCount=${metrics.pendingEvidence}, ExpiringSoonCount=${metrics.expiringEvidenceCount}, ExpiredCount=${metrics.expiredEvidenceCount}, OpenRisks=${metrics.openRisks}, CriticalGaps=${metrics.criticalGaps}, OverdueTasks=${metrics.overdueTasks}`,
    `Controls needing attention (IDs & statuses only):\n${gapControls || 'None'}`,
    `Active risk metadata (no sensitive descriptions):\n${topRisks || 'None'}`,
  ].join('\n\n');
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = CLIENT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchAiStatus(): Promise<AiBackendStatus> {
  const configuredExternalBase = Boolean(getApiBaseUrl());
  try {
    const res = await fetchWithTimeout(
      buildApiUrl('/api/ai/status'),
      { headers: { Accept: 'application/json' } },
      8_000
    );
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      if (configuredExternalBase) {
        return {
          available: false,
          configured: false,
          mode: 'demo',
          model: 'Backend Unavailable',
          message: `Configured VITE_API_BASE_URL responded with HTTP ${res.status}.`,
        };
      }
      return DEMO_STATUS;
    }
    return (await res.json()) as AiBackendStatus;
  } catch {
    if (configuredExternalBase) {
      return {
        available: false,
        configured: false,
        mode: 'demo',
        model: 'Backend Unreachable',
        message: 'Configured VITE_API_BASE_URL could not be reached. Check CORS and backend health.',
      };
    }
    return DEMO_STATUS;
  }
}

function generateMockCopilotReply(question: string, state: AppState): string {
  const q = question.toLowerCase();
  const effectiveControls = getEffectiveControls(state.controls, state.evidence);
  const metrics = calculateDashboardMetrics(
    state.profile,
    state.controls,
    state.evidence,
    state.risks,
    state.tasks
  );
  const missingOrExpiredControls = effectiveControls.filter(
    (c) =>
      state.profile.applicableCategories.includes(c.category) &&
      (c.evidenceStatus === 'Missing' || c.evidenceStatus === 'Expired')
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
    const missList = missingOrExpiredControls
      .slice(0, 5)
      .map((c) => `- ${c.id}: ${c.name} (${c.evidenceStatus}, owner ${c.owner})`)
      .join('\n');
    return `### Evidence Review Summary (DEMO SIMULATION)\n\nVerified evidence coverage currently stands at **${metrics.evidenceCoveragePercent}%** across applicable Trust Services categories (expired items are excluded), with **${metrics.pendingEvidence}** unexpired item(s) awaiting review.\n\n**Expired / Expiring Soon:**\n${expList || '- No items currently flagged within 30 days.'}\n\n**Controls with Missing or Expired Evidence:**\n${missList || '- All applicable controls currently have unexpired linked evidence.'}\n\n*Simulated local output — confirm completeness with your internal reviewer or independent CPA auditor.*`;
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
    return `### Top Open Risk Priorities (DEMO SIMULATION)\n\nYou have **${metrics.openRisks}** active risks (${metrics.criticalRisks} Critical).\n\n${riskLines || '- No active risks logged.'}\n\nConsider verifying mitigation dates against your target audit date (${state.profile.auditTargetDate}).\n\n*Simulated local output — risk acceptance requires formal management sign-off.*`;
  }

  if (q.includes('type i') || q.includes('type ii') || q.includes('concept') || q.includes('difference')) {
    return `### SOC 2 Type I vs. Type II (DEMO SIMULATION)\n\n- **SOC 2 Type I** evaluates the *design* of security controls at a single point in time.\n- **SOC 2 Type II** evaluates both the *design* and *operating effectiveness* of those controls across an observation window (typically 3–12 months; currently configured as **${state.profile.observationWindowMonths} months** in your workspace).\n\nYour workspace tracks **${metrics.implementedControls}/${metrics.totalControls}** implemented controls toward your **${state.profile.framework}** internal planning estimate.\n\n*Note: Readiness scores are internal planning estimates and do not represent official certification or audit approval.*`;
  }

  if (q.includes('policy') || q.includes('template')) {
    return `### Security Policy Recommendations (DEMO SIMULATION)\n\nYou can generate and customize all 6 core policy drafts inside **Policy Generator**:\n- Information Security Policy (CC1.1–CC2.1)\n- Access Control Policy (CC6.1–CC6.3)\n- Incident Response Policy (CC7.3–CC7.5)\n- Change Management Policy (CC8.1)\n- Vendor Management Policy (CC9.2)\n- Backup and Disaster Recovery Policy (A1.2–A1.3)\n\nStart by reviewing policies mapped to controls with active gaps, then route drafts for executive sign-off.\n\n*Simulated draft guidance — policy drafts require human and legal review before adoption.*`;
  }

  return `### Compliance Readiness Snapshot (DEMO SIMULATION)\n\n- **Internal Planning Estimate:** ${metrics.readinessScore}% (${metrics.implementedControls}/${metrics.totalControls} controls implemented)\n- **Verified Evidence Coverage:** ${metrics.evidenceCoveragePercent}% (${metrics.expiringEvidenceCount} expiring soon, ${metrics.expiredEvidenceCount} expired and excluded)\n- **Open Risks & Gaps:** ${metrics.openRisks} open/mitigating risks, ${metrics.criticalGaps} critical control gaps\n- **Audit Timeline:** ${metrics.daysUntilAudit} days until ${state.profile.auditTargetDate} (${metrics.overdueTasks} overdue task(s))\n\n**Recommended immediate focus:**\n1. Refresh expired evidence artifacts linked to critical controls.\n2. Assign owners and completion dates for controls marked Not Started.\n3. Run **AI Gap Analysis** to convert open deficiencies into tracked risks or timeline tasks.\n\n*Disclaimer: Simulated demo analysis based on workspace data. This tool does not certify compliance or guarantee audit passage.*`;
}

export async function handleResponseOrFallback<T>(
  res: Response,
  fallbackFn: () => T
): Promise<{ data?: T; json?: unknown }> {
  const contentType = res.headers.get('content-type') || '';
  const hasExternalBase = Boolean(getApiBaseUrl());

  // Static hosting (GitHub Pages) returns 404 HTML when no same-origin backend exists
  if (!hasExternalBase && res.status === 404 && !contentType.includes('application/json')) {
    return { data: fallbackFn() };
  }

  // Only allow demo fallback when backend explicitly reports AI_NOT_CONFIGURED (missing GEMINI_API_KEY)
  if (res.status === 503 && contentType.includes('application/json')) {
    const payload = (await res.json()) as { code?: string; error?: string };
    if (payload?.code === 'AI_NOT_CONFIGURED') {
      return { data: fallbackFn() };
    }
    throw new Error(payload?.error || 'Backend AI service unavailable (503).');
  }

  // NEVER silently convert 401/403/429/500/502/504 errors into simulated success responses
  if (!res.ok) {
    const errData = contentType.includes('application/json')
      ? ((await res.json()) as { error?: string })
      : { error: `Request failed (HTTP ${res.status})` };
    throw new Error(errData?.error || `AI request failed (HTTP ${res.status}).`);
  }

  return { json: await res.json() };
}

export async function askAegisCopilot(
  message: string,
  history: CopilotMessage[],
  state: AppState
): Promise<{ reply: string; source: 'Live Gemini' | 'Demo Simulation' }> {
  const contextSummary = buildWorkspaceSnapshot(state);
  const hasExternalBase = Boolean(getApiBaseUrl());

  try {
    const res = await fetchWithTimeout(buildApiUrl('/api/ai/copilot'), {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify({
        message,
        contextSummary,
        history: history.map((m) => ({ role: m.role, content: m.content })),
      }),
    });

    const outcome = await handleResponseOrFallback(res, () => ({
      reply: generateMockCopilotReply(message, state),
      source: 'Demo Simulation' as const,
    }));
    if (outcome.data) return outcome.data;

    const data = outcome.json as { reply: string; source?: 'Live Gemini' | 'Demo Simulation' };
    return { reply: data.reply, source: data.source || 'Live Gemini' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out waiting for AI backend response.');
    }
    // Only fall back to simulation on same-origin static deploy network absence
    if (!hasExternalBase && err instanceof TypeError) {
      return { reply: generateMockCopilotReply(message, state), source: 'Demo Simulation' };
    }
    throw err;
  }
}

function generateMockGapFindings(
  state: AppState,
  focusCategory: TrustCategory | 'All Applicable'
): GapFinding[] {
  const effectiveControls = getEffectiveControls(state.controls, state.evidence);
  const scoped = effectiveControls.filter((c) => {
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
        : control.evidenceStatus === 'Missing' || control.evidenceStatus === 'Expired'
        ? 'High'
        : 'Medium';

    const issueSummary =
      control.evidenceStatus === 'Expired'
        ? `${control.id} (${control.name}) has only expired linked evidence and is excluded from verified coverage.`
        : control.evidenceStatus === 'Missing'
        ? `${control.id} (${control.name}) is currently "${control.implementationStatus}" with missing audit evidence.`
        : control.evidenceStatus === 'Expiring Soon'
        ? `${control.id} (${control.name}) has linked evidence approaching expiration and needs timely renewal.`
        : `${control.id} (${control.name}) is marked "${control.implementationStatus}" with effective evidence status "${control.evidenceStatus}".`;

    return {
      id: generateId('GAP'),
      title: `${control.id} — ${control.name}`,
      severity,
      category: control.category,
      linkedControlId: control.id,
      issueSummary,
      potentialRisk: `Incomplete execution or unverified/expired artifacts for ${control.criteriaRef} could raise an exception during SOC 2 sampling and leave ${control.category.toLowerCase()} risk unmitigated.`,
      remediationSteps: [
        `Confirm control design owner (${control.owner}) and validate current operating procedures for ${control.criteriaRef}.`,
        'Log refreshed, unexpired evidence artifact metadata covering the current observation period.',
        'Approve the evidence record in Evidence Vault to update effective coverage and readiness metrics.',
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
  const hasExternalBase = Boolean(getApiBaseUrl());

  try {
    const res = await fetchWithTimeout(buildApiUrl('/api/ai/gap-analysis'), {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify({ focusCategory, snapshot }),
    });

    const outcome = await handleResponseOrFallback(res, () => ({
      findings: generateMockGapFindings(state, focusCategory),
      source: 'Demo Simulation' as const,
    }));
    if (outcome.data) return outcome.data;

    const validControlIds = new Set(state.controls.map((c) => c.id.toUpperCase()));
    const data = outcome.json as { findings: Array<Partial<GapFinding>>; source?: 'Live Gemini' };
    const normalized: GapFinding[] = (data.findings || []).map((f) => {
      const candidateControl = f.linkedControlId ? String(f.linkedControlId).trim() : undefined;
      const safeLinkedControlId =
        candidateControl && validControlIds.has(candidateControl.toUpperCase())
          ? state.controls.find((c) => c.id.toUpperCase() === candidateControl.toUpperCase())?.id
          : undefined;

      return {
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
        linkedControlId: safeLinkedControlId,
        issueSummary: String(f.issueSummary || 'Requires review.').slice(0, 500),
        potentialRisk: String(f.potentialRisk || 'Potential control deficiency.').slice(0, 500),
        remediationSteps: Array.isArray(f.remediationSteps)
          ? f.remediationSteps.map((s) => String(s).slice(0, 260)).slice(0, 5)
          : ['Review control design and attach verified evidence.'],
        suggestedOwner: String(f.suggestedOwner || state.profile.securityLead).slice(0, 80),
        targetDays:
          typeof f.targetDays === 'number' && f.targetDays > 0
            ? Math.min(180, Math.round(f.targetDays))
            : 21,
        status: 'Draft',
        source: 'Live Gemini',
        createdAt: new Date().toISOString(),
      };
    });

    return { findings: normalized, source: 'Live Gemini' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out waiting for gap analysis response.');
    }
    if (!hasExternalBase && err instanceof TypeError) {
      return { findings: generateMockGapFindings(state, focusCategory), source: 'Demo Simulation' };
    }
    throw err;
  }
}

function buildSimulatedPolicy(policyKey: PolicyKey, state: AppState, extraContext: string): string {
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
  return `${tpl.content}${addendum}\n\n> *Source: Demo Simulation template — requires human and legal review.*`;
}

export async function generatePolicyDraft(
  policyKey: PolicyKey,
  state: AppState,
  extraContext: string
): Promise<{ content: string; source: 'Live Gemini' | 'Demo Simulation' }> {
  const meta = POLICY_META[policyKey];
  const hasExternalBase = Boolean(getApiBaseUrl());

  try {
    const res = await fetchWithTimeout(buildApiUrl('/api/ai/policy-draft'), {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify({
        policyKey,
        policyTitle: meta.title,
        orgName: state.profile.name,
        cloudEnvironment: state.profile.cloudEnvironment,
        securityLead: state.profile.securityLead,
        extraContext,
      }),
    });

    const outcome = await handleResponseOrFallback(res, () => ({
      content: buildSimulatedPolicy(policyKey, state, extraContext),
      source: 'Demo Simulation' as const,
    }));
    if (outcome.data) return outcome.data;

    const data = outcome.json as { content: string; source?: 'Live Gemini' };
    return { content: data.content, source: 'Live Gemini' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out waiting for policy draft generation.');
    }
    if (!hasExternalBase && err instanceof TypeError) {
      return {
        content: buildSimulatedPolicy(policyKey, state, extraContext),
        source: 'Demo Simulation',
      };
    }
    throw err;
  }
}
