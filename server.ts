import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { RCA_SCHEMA_VERSION } from './src/types/rca.ts';
import {
  formatRcaMarkdown,
  validateRcaGenerateRequest,
  validateRcaReport,
} from './src/utils/rca.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
// Fail closed: production unless development mode is requested explicitly (`npm run dev`).
const IS_PROD = !(process.argv.includes('--dev') || process.env.NODE_ENV === 'development');

// Configurable Gemini model name (no hardcoded model requirement in deployments)
const MODEL_NAME = process.env.GEMINI_MODEL?.trim() || 'gemini-helium';
const REQUEST_TIMEOUT_MS = Math.max(
  3000,
  Math.min(60000, Number(process.env.AI_REQUEST_TIMEOUT_MS) || 25000)
);
const RATE_LIMIT_WINDOW_MS = Math.max(
  10000,
  Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 60000
);
const RATE_LIMIT_MAX = Math.max(1, Number(process.env.AI_RATE_LIMIT_MAX) || 20);

const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
const aiApiToken = process.env.AI_API_TOKEN?.trim() || '';
const allowUnauthenticatedInProd = process.env.ALLOW_UNAUTHENTICATED_AI === 'true';

const configuredOrigins = new Set(
  [process.env.APP_URL || '', ...(process.env.ALLOWED_ORIGINS || '').split(',')]
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => {
      try {
        if (!o) return false;
        const parsed = new URL(o);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    })
);

const aiClient = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const VALID_POLICY_KEYS = new Set([
  'information-security',
  'access-control',
  'incident-response',
  'change-management',
  'vendor-management',
  'backup-dr',
]);

const VALID_FOCUS_CATEGORIES = new Set([
  'All Applicable',
  'Security',
  'Availability',
  'Processing Integrity',
  'Confidentiality',
  'Privacy',
]);

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function timingSafeTokenMatch(provided: string, expected: string): boolean {
  const providedHash = crypto.createHash('sha256').update(provided).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`AI request timed out after ${Math.round(timeoutMs / 1000)}s.`) as Error & {
        status?: number;
        code?: string;
      };
      err.status = 504;
      err.code = 'AI_TIMEOUT';
      reject(err);
    }, timeoutMs);
    promise.then(
      (result) => {
        clearTimeout(timer);
        resolve(result);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function sendGeminiError(res: Response, error: unknown): void {
  const errObj = error as { status?: number; message?: string; code?: string };
  if (errObj?.code === 'AI_TIMEOUT' || errObj?.status === 504) {
    res.status(504).json({
      code: 'AI_TIMEOUT',
      error: 'The AI service timed out before returning a response. Please retry.',
    });
    return;
  }

  const status =
    typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : 500;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : '';

  if (status === 401) {
    res.status(401).json({
      code: 'AI_UNAUTHORIZED',
      error: 'Upstream AI authentication failed. Verify server-side credentials.',
    });
    return;
  }
  if (status === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    res.status(403).json({
      code: 'AI_PERMISSION_DENIED',
      error: 'AI authorization failed. Check the configured API key in server secrets.',
    });
    return;
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      code: 'AI_QUOTA_EXCEEDED',
      error: 'AI quota limit reached. Please retry shortly or verify billing quota.',
    });
    return;
  }
  if (status === 404) {
    res.status(404).json({
      code: 'AI_MODEL_NOT_FOUND',
      error: 'Configured GEMINI_MODEL was not found or is unavailable.',
    });
    return;
  }
  if (status === 400) {
    res.status(400).json({
      code: 'AI_BAD_REQUEST',
      error: 'The AI service rejected the request parameters.',
    });
    return;
  }
  res.status(502).json({
    code: 'AI_UPSTREAM_ERROR',
    error: 'Upstream AI service encountered an error. Please try again later.',
  });
}

// Simple in-memory sliding-window rate limiter per client IP
const rateBuckets = new Map<string, number[]>();

function pruneRateBuckets(now: number): void {
  if (rateBuckets.size < 500) return;
  for (const [key, timestamps] of rateBuckets.entries()) {
    const active = timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (active.length === 0) {
      rateBuckets.delete(key);
    } else {
      rateBuckets.set(key, active);
    }
  }
}

function aiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  pruneRateBuckets(now);
  const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  const bucket = (rateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);

  if (bucket.length >= RATE_LIMIT_MAX) {
    const oldest = bucket[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      code: 'RATE_LIMITED',
      error: `Too many AI requests. Please wait ${retryAfterSec}s before trying again.`,
    });
    return;
  }

  bucket.push(now);
  rateBuckets.set(ip, bucket);
  next();
}

function requireAiAuth(req: Request, res: Response, next: NextFunction): void {
  // Always fail closed in production if live AI is enabled without configured auth
  if (IS_PROD && aiClient && !aiApiToken && !allowUnauthenticatedInProd) {
    res.status(503).json({
      code: 'AUTH_NOT_CONFIGURED',
      error: 'Live AI endpoints require AI_API_TOKEN to be configured in production.',
    });
    return;
  }

  if (!aiApiToken) {
    next();
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      code: 'UNAUTHORIZED',
      error: 'Authentication required. Provide a valid Authorization: Bearer token.',
    });
    return;
  }
  const providedToken = authHeader.slice('Bearer '.length).trim();
  if (!providedToken || !timingSafeTokenMatch(providedToken, aiApiToken)) {
    res.status(401).json({
      code: 'UNAUTHORIZED',
      error: 'Invalid authentication credentials.',
    });
    return;
  }

  next();
}

function requireAiConfigured(_req: Request, res: Response, next: NextFunction): void {
  if (!aiClient) {
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error: 'Server-side GEMINI_API_KEY is not configured.',
    });
    return;
  }
  next();
}

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}
app.use(express.json({ limit: '128kb' }));

// Security headers suitable for iframe preview (avoid X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Restrictive CORS allowlist for /api/* (never wildcard on authenticated APIs)
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const originHeader = req.headers.origin;
  if (originHeader) {
    const normalizedOrigin = originHeader.replace(/\/+$/, '');
    const hostHeader = req.headers.host || '';
    const isSameHost =
      normalizedOrigin === `http://${hostHeader}` || normalizedOrigin === `https://${hostHeader}`;

    if (isSameHost || configuredOrigins.has(normalizedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '600');
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ code: 'CORS_DENIED', error: 'Origin is not permitted.' });
      return;
    } else {
      res.status(403).json({ code: 'CORS_DENIED', error: 'Origin is not permitted.' });
      return;
    }
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.json({
    available: true,
    configured: Boolean(aiClient),
    authRequired: Boolean(aiApiToken) || (IS_PROD && Boolean(aiClient) && !allowUnauthenticatedInProd),
    mode: aiClient ? 'live' : 'demo',
    model: aiClient ? MODEL_NAME : 'Local Simulation',
    message: aiClient
      ? 'Server-side Gemini API connected for draft compliance analysis and Aegis Copilot.'
      : 'No server-side GEMINI_API_KEY configured. Using transparent local demo simulation.',
  });
});

app.post(
  '/api/ai/copilot',
  aiRateLimit,
  requireAiConfigured,
  requireAiAuth,
  async (req: Request, res: Response) => {
    const question = clampString(req.body?.message, 2000);
    if (!question) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Message is required.' });
      return;
    }

    const contextSummary = clampString(req.body?.contextSummary, 6000);
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
    const historyTranscript = rawHistory
      .filter((entry: unknown) => {
        if (!entry || typeof entry !== 'object') return false;
        const e = entry as { role?: unknown; content?: unknown };
        return (e.role === 'user' || e.role === 'assistant') && typeof e.content === 'string';
      })
      .map((entry: { role: string; content: string }) => {
        const label = entry.role === 'user' ? 'User' : 'Aegis Copilot';
        return `${label}: ${entry.content.slice(0, 1000)}`;
      })
      .join('\n\n');

    const systemInstruction = [
      'You are Aegis Copilot, an enterprise SOC 2 readiness assistant for IT, Security, Cloud Infrastructure, and GRC teams.',
      'Help users understand SOC 2 Trust Services Criteria, identify missing/expired evidence coverage, prioritize risks, suggest practical remediation steps, and explain audit preparation.',
      'Keep responses concise, structured with short headings or bullet lists, and grounded strictly in the provided sanitized metrics snapshot.',
      'IMPORTANT: Never claim the organization is SOC 2 certified, audit-ready, or guaranteed to pass an audit. Frame recommendations as draft planning guidance requiring human review and independent CPA auditor judgment.',
      'Do not generate raw HTML or script tags. Use clean plain text and light Markdown bullets only.',
    ].join('\n');

    const promptParts = [
      contextSummary ? `Sanitized workspace summary (aggregate metadata only):\n${contextSummary}` : '',
      historyTranscript ? `Recent conversation:\n${historyTranscript}` : '',
      `User question: ${question}`,
    ].filter(Boolean);

    try {
      const interaction = await withTimeout(
        aiClient!.interactions.create({
          model: MODEL_NAME,
          system_instruction: systemInstruction,
          input: promptParts.join('\n\n'),
          generation_config: { thinking_level: 'low' },
          store: false,
        }),
        REQUEST_TIMEOUT_MS
      );

      const text =
        interaction.output_text?.trim() ||
        'No response generated. Please try rephrasing your question.';
      res.json({ reply: text, source: 'Live Gemini', model: MODEL_NAME });
    } catch (error) {
      sendGeminiError(res, error);
    }
  }
);

app.post(
  '/api/ai/gap-analysis',
  aiRateLimit,
  requireAiConfigured,
  requireAiAuth,
  async (req: Request, res: Response) => {
    const focusCategory = clampString(req.body?.focusCategory, 60) || 'All Applicable';
    if (!VALID_FOCUS_CATEGORIES.has(focusCategory)) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Invalid focusCategory.' });
      return;
    }

    const snapshot = clampString(req.body?.snapshot, 10000);
    if (!snapshot) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Sanitized workspace snapshot is required for gap analysis.',
      });
      return;
    }

    try {
      const interaction = await withTimeout(
        aiClient!.interactions.create({
          model: MODEL_NAME,
          system_instruction:
            'You are a senior SOC 2 GRC readiness analyst. Identify up to 5 actionable compliance gaps from the provided sanitized control and risk metadata snapshot. Never claim certification or guaranteed audit pass. Output strictly valid JSON matching the schema.',
          input: `Focus area: ${focusCategory}\n\nSanitized workspace metadata:\n${snapshot}\n\nReturn concrete remediation draft findings requiring human review.`,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                findings: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      severity: { type: 'string', enum: ['Critical', 'High', 'Medium', 'Low'] },
                      category: {
                        type: 'string',
                        enum: [
                          'Security',
                          'Availability',
                          'Processing Integrity',
                          'Confidentiality',
                          'Privacy',
                        ],
                      },
                      linkedControlId: { type: 'string' },
                      issueSummary: { type: 'string' },
                      potentialRisk: { type: 'string' },
                      remediationSteps: {
                        type: 'array',
                        items: { type: 'string' },
                      },
                      suggestedOwner: { type: 'string' },
                      targetDays: { type: 'integer' },
                    },
                    required: [
                      'title',
                      'severity',
                      'category',
                      'issueSummary',
                      'potentialRisk',
                      'remediationSteps',
                      'suggestedOwner',
                      'targetDays',
                    ],
                  },
                },
              },
              required: ['findings'],
            },
          },
        }),
        REQUEST_TIMEOUT_MS
      );

      const rawJson = interaction.output_text?.trim() || '{"findings":[]}';
      let parsed: { findings?: unknown[] };
      try {
        parsed = JSON.parse(rawJson) as { findings?: unknown[] };
      } catch {
        res.status(502).json({
          code: 'AI_INVALID_RESPONSE',
          error: 'AI returned malformed JSON for gap analysis.',
        });
        return;
      }

      const findings = Array.isArray(parsed.findings) ? parsed.findings.slice(0, 6) : [];
      res.json({ findings, source: 'Live Gemini', model: MODEL_NAME });
    } catch (error) {
      sendGeminiError(res, error);
    }
  }
);

app.post(
  '/api/ai/policy-draft',
  aiRateLimit,
  requireAiConfigured,
  requireAiAuth,
  async (req: Request, res: Response) => {
    const policyKey = clampString(req.body?.policyKey, 60);
    const policyTitle = clampString(req.body?.policyTitle, 120);
    const orgName = clampString(req.body?.orgName, 120) || 'Organization';
    const cloudEnvironment = clampString(req.body?.cloudEnvironment, 160) || 'Cloud Infrastructure';
    const securityLead = clampString(req.body?.securityLead, 120) || 'Security Lead';
    const extraContext = clampString(req.body?.extraContext, 1000);

    if (!VALID_POLICY_KEYS.has(policyKey) || !policyTitle) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Invalid policy type requested.' });
      return;
    }

    try {
      const interaction = await withTimeout(
        aiClient!.interactions.create({
          model: MODEL_NAME,
          system_instruction:
            'You are a GRC technical writer drafting SOC 2 readiness security policies in clean Markdown. Include document metadata header, Purpose, Scope, Roles, Core Standards, Monitoring/Exceptions, Review Cadence, and a short disclaimer that this is an editable draft requiring human and legal review. Never claim certification or compliance guarantee.',
          input: [
            `Policy Title: ${policyTitle}`,
            `Organization: ${orgName}`,
            `Cloud Environment: ${cloudEnvironment}`,
            `Policy Owner: ${securityLead}`,
            extraContext ? `Additional organizational requirements: ${extraContext}` : '',
            'Write a crisp, practical, enterprise-ready Markdown draft (400-650 words).',
          ]
            .filter(Boolean)
            .join('\n'),
          generation_config: { thinking_level: 'low' },
          store: false,
        }),
        REQUEST_TIMEOUT_MS
      );

      const content = interaction.output_text?.trim();
      if (!content) {
        res.status(502).json({
          code: 'AI_EMPTY_RESPONSE',
          error: 'AI returned an empty policy draft.',
        });
        return;
      }
      res.json({ content, source: 'Live Gemini', model: MODEL_NAME });
    } catch (error) {
      sendGeminiError(res, error);
    }
  }
);

app.post(
  '/api/rca/generate',
  aiRateLimit,
  requireAiConfigured,
  requireAiAuth,
  async (req: Request, res: Response) => {
    const validatedReq = validateRcaGenerateRequest(req.body);
    if (!validatedReq.ok) {
      res.status(400).json({ code: 'INVALID_INPUT', error: validatedReq.error });
      return;
    }

    const { incident, controlContext, organizationContext } = validatedReq.request;

    const systemInstruction = [
      'You are a senior incident commander and SOC 2 GRC specialist preparing a structured Root Cause Analysis (RCA) draft.',
      'Analyze strictly the sanitized incident metadata and control status summary provided. Do NOT request, invent, or assume raw secrets, customer PII, or unprovided forensic logs.',
      'Include clear, evidence-grounded hypotheses, chronological timeline phases, a 5 Whys causal chain, categorized contributing factors, and verifiable corrective action items with owners, YYYY-MM-DD due dates, statuses, and verification criteria.',
      'Output strictly valid JSON matching the required schema. Never claim official SOC 2 certification, legal clearance, or guaranteed audit passage.',
    ].join('\n');

    const prompt = [
      `Incident: ${incident.id} — ${incident.title}`,
      `Severity: ${incident.severity} | Status: ${incident.status} | Category: ${incident.category}`,
      `Affected Service: ${incident.affectedService} | Detected: ${incident.detectedAt}${incident.resolvedAt ? ` | Resolved: ${incident.resolvedAt}` : ''}`,
      `Linked Controls: ${incident.linkedControlIds.join(', ') || 'None specified'}`,
      `Summary: ${incident.summary}`,
      incident.notesExcerpt ? `Sanitized Notes Excerpt: ${incident.notesExcerpt}` : '',
      organizationContext
        ? `Organization Context: ${organizationContext.framework} · ${organizationContext.cloudEnvironment}`
        : '',
      controlContext && controlContext.length > 0
        ? `Linked Control Statuses:\n${controlContext
            .map(
              (c) =>
                `- ${c.id} (${c.category}): Impl=${c.implementationStatus}, EffectiveEvidence=${c.evidenceStatus}`
            )
            .join('\n')}`
        : '',
      'Generate a practical, auditable RCA draft in JSON.',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await withTimeout(
        aiClient!.interactions.create({
          model: MODEL_NAME,
          system_instruction: systemInstruction,
          input: prompt,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                primaryHypothesis: { type: 'string' },
                secondaryHypotheses: { type: 'array', items: { type: 'string' } },
                confidence: { type: 'string', enum: ['Low', 'Medium', 'High'] },
                soc2Criteria: { type: 'array', items: { type: 'string' } },
                timeline: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      timestamp: { type: 'string' },
                      phase: {
                        type: 'string',
                        enum: [
                          'Detection',
                          'Triage',
                          'Containment',
                          'Eradication',
                          'Recovery',
                          'Follow-up',
                        ],
                      },
                      event: { type: 'string' },
                      evidenceRef: { type: 'string' },
                    },
                    required: ['timestamp', 'phase', 'event'],
                  },
                },
                fiveWhys: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      step: { type: 'integer' },
                      question: { type: 'string' },
                      answer: { type: 'string' },
                      evidenceBasis: { type: 'string' },
                    },
                    required: ['step', 'question', 'answer', 'evidenceBasis'],
                  },
                },
                contributingFactors: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      category: {
                        type: 'string',
                        enum: [
                          'Technical',
                          'Process',
                          'People',
                          'Monitoring',
                          'Third-Party',
                          'Change Management',
                        ],
                      },
                      factor: { type: 'string' },
                      impact: { type: 'string', enum: ['Primary', 'Secondary', 'Latent'] },
                      linkedControlId: { type: 'string' },
                    },
                    required: ['category', 'factor', 'impact'],
                  },
                },
                actionItems: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      owner: { type: 'string' },
                      dueDate: { type: 'string' },
                      status: {
                        type: 'string',
                        enum: ['Open', 'In Progress', 'Blocked', 'Verified'],
                      },
                      verificationCriteria: { type: 'string' },
                      linkedControlId: { type: 'string' },
                    },
                    required: ['title', 'owner', 'dueDate', 'status', 'verificationCriteria'],
                  },
                },
                limitations: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'summary',
                'primaryHypothesis',
                'secondaryHypotheses',
                'confidence',
                'soc2Criteria',
                'timeline',
                'fiveWhys',
                'contributingFactors',
                'actionItems',
                'limitations',
              ],
            },
          },
        }),
        REQUEST_TIMEOUT_MS
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({
          code: 'AI_EMPTY_RESPONSE',
          error: 'AI returned an empty RCA response.',
        });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson) as Record<string, unknown>;
      } catch {
        res.status(502).json({
          code: 'AI_INVALID_RESPONSE',
          error: 'AI returned malformed JSON for RCA generation.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const reportCandidate = {
        schemaVersion: RCA_SCHEMA_VERSION,
        id: `RCA-${incident.id}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        incidentId: incident.id,
        summary: parsed.summary,
        primaryHypothesis: parsed.primaryHypothesis,
        secondaryHypotheses: parsed.secondaryHypotheses,
        confidence: parsed.confidence,
        soc2Criteria: parsed.soc2Criteria,
        timeline: Array.isArray(parsed.timeline)
          ? parsed.timeline.slice(0, 12).map((item, idx) => ({
              id: `EVT-${idx + 1}`,
              ...(item && typeof item === 'object' ? (item as Record<string, unknown>) : {}),
            }))
          : [],
        fiveWhys: Array.isArray(parsed.fiveWhys) ? parsed.fiveWhys.slice(0, 5) : [],
        contributingFactors: Array.isArray(parsed.contributingFactors)
          ? parsed.contributingFactors.slice(0, 8).map((item, idx) => ({
              id: `CF-${idx + 1}`,
              ...(item && typeof item === 'object' ? (item as Record<string, unknown>) : {}),
            }))
          : [],
        actionItems: Array.isArray(parsed.actionItems)
          ? parsed.actionItems.slice(0, 10).map((item, idx) => ({
              id: `ACT-${idx + 1}`,
              ...(item && typeof item === 'object' ? (item as Record<string, unknown>) : {}),
            }))
          : [],
        limitations: parsed.limitations,
        source: 'Live Gemini' as const,
        model: MODEL_NAME,
        generatedAt: nowIso,
        updatedAt: nowIso,
        redactionSummary: incident.redactionStats,
      };

      const validatedReport = validateRcaReport(reportCandidate);
      if (!validatedReport.ok) {
        res.status(502).json({
          code: 'AI_INVALID_SCHEMA',
          error: `AI RCA output failed schema validation: ${validatedReport.error}`,
        });
        return;
      }

      const markdown = formatRcaMarkdown(validatedReport.report, incident);
      res.json({
        report: validatedReport.report,
        markdown,
        source: 'Live Gemini',
        model: MODEL_NAME,
      });
    } catch (error) {
      sendGeminiError(res, error);
    }
  }
);

async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      console.warn('No dist/ folder found. Run `npm run build` to serve the web app.');
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Aegis AI server running at http://localhost:${PORT} (AI mode: ${aiClient ? 'live' : 'demo'}, model: ${MODEL_NAME})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
