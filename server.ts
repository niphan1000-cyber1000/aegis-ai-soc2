import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MODEL_NAME = 'gemini-helium';

const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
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

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sendGeminiError(res: Response, error: unknown): void {
  const errObj = error as { status?: number; message?: string; code?: number };
  const status =
    typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : 500;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : 'Upstream AI request failed.';

  if (status === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    res.status(status).json({
      error: 'AI authentication failed. Check the configured API key in Settings > Secrets.',
    });
    return;
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error: 'AI quota limit reached. Please retry shortly or verify billing quota in Settings > Secrets.',
    });
    return;
  }
  res.status(status).json({ error: rawMessage.slice(0, 300) });
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

// Security headers suitable for iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.json({
    available: true,
    configured: Boolean(aiClient),
    mode: aiClient ? 'live' : 'demo',
    model: MODEL_NAME,
    message: aiClient
      ? 'Server-side Gemini API connected for draft compliance analysis and Aegis Copilot.'
      : 'No server-side GEMINI_API_KEY configured. Using transparent local demo simulation.',
  });
});

app.post('/api/ai/copilot', async (req: Request, res: Response) => {
  if (!aiClient) {
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error: 'Server-side AI is not configured.',
    });
    return;
  }

  const question = clampString(req.body?.message, 2000);
  if (!question) {
    res.status(400).json({ error: 'Message is required.' });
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
    'Help users understand SOC 2 Trust Services Criteria, identify missing evidence, prioritize risks, suggest practical remediation steps, and explain audit preparation.',
    'Keep responses concise, structured with short headings or bullet lists, and grounded in the provided workspace snapshot.',
    'IMPORTANT: Never claim the organization is SOC 2 certified, audit-ready, or guaranteed to pass an audit. Frame recommendations as draft guidance requiring human review and independent CPA auditor judgment.',
    'Do not generate raw HTML or script tags. Use clean plain text and light Markdown bullets only.',
  ].join('\n');

  const promptParts = [
    contextSummary ? `Current workspace snapshot (demo data):\n${contextSummary}` : '',
    historyTranscript ? `Recent conversation:\n${historyTranscript}` : '',
    `User question: ${question}`,
  ].filter(Boolean);

  try {
    const interaction = await aiClient.interactions.create({
      model: MODEL_NAME,
      system_instruction: systemInstruction,
      input: promptParts.join('\n\n'),
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const text = interaction.output_text?.trim() || 'No response generated. Please try rephrasing your question.';
    res.json({ reply: text, source: 'Live Gemini', model: MODEL_NAME });
  } catch (error) {
    sendGeminiError(res, error);
  }
});

app.post('/api/ai/gap-analysis', async (req: Request, res: Response) => {
  if (!aiClient) {
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error: 'Server-side AI is not configured.',
    });
    return;
  }

  const focusCategory = clampString(req.body?.focusCategory, 60) || 'All Applicable';
  const snapshot = clampString(req.body?.snapshot, 10000);
  if (!snapshot) {
    res.status(400).json({ error: 'Workspace snapshot is required for gap analysis.' });
    return;
  }

  try {
    const interaction = await aiClient.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are a senior SOC 2 GRC readiness analyst. Identify up to 5 actionable compliance gaps from the provided controls, evidence, and risks snapshot. Never claim certification or guaranteed audit pass. Output strictly valid JSON matching the schema.',
      input: `Focus area: ${focusCategory}\n\nWorkspace state:\n${snapshot}\n\nReturn concrete remediation draft findings requiring human review.`,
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
                    enum: ['Security', 'Availability', 'Processing Integrity', 'Confidentiality', 'Privacy'],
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
    });

    const rawJson = interaction.output_text?.trim() || '{"findings":[]}';
    const parsed = JSON.parse(rawJson) as { findings?: unknown[] };
    const findings = Array.isArray(parsed.findings) ? parsed.findings.slice(0, 6) : [];
    res.json({ findings, source: 'Live Gemini', model: MODEL_NAME });
  } catch (error) {
    sendGeminiError(res, error);
  }
});

app.post('/api/ai/policy-draft', async (req: Request, res: Response) => {
  if (!aiClient) {
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error: 'Server-side AI is not configured.',
    });
    return;
  }

  const policyKey = clampString(req.body?.policyKey, 60);
  const policyTitle = clampString(req.body?.policyTitle, 120);
  const orgName = clampString(req.body?.orgName, 120) || 'Organization';
  const cloudEnvironment = clampString(req.body?.cloudEnvironment, 160) || 'Cloud Infrastructure';
  const securityLead = clampString(req.body?.securityLead, 120) || 'Security Lead';
  const extraContext = clampString(req.body?.extraContext, 1000);

  if (!VALID_POLICY_KEYS.has(policyKey) || !policyTitle) {
    res.status(400).json({ error: 'Invalid policy type requested.' });
    return;
  }

  try {
    const interaction = await aiClient.interactions.create({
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
    });

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'AI returned an empty policy draft.' });
      return;
    }
    res.json({ content, source: 'Live Gemini', model: MODEL_NAME });
  } catch (error) {
    sendGeminiError(res, error);
  }
});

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
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aegis AI server running at http://localhost:${PORT} (AI mode: ${aiClient ? 'live' : 'demo'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
