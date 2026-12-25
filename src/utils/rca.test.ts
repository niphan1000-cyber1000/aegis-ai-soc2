import assert from 'node:assert/strict';
import test from 'node:test';
import { RCA_SCHEMA_VERSION, RCA_STORAGE_KEY, type IncidentRecord, type RcaStoreV1 } from '../types/rca.ts';
import { createInitialRcaStore } from '../data/rcaSeedData.ts';
import {
  formatRcaMarkdown,
  loadRcaStore,
  sanitizeIncidentForRca,
  saveRcaStore,
  validateIncidentRecord,
  validateRcaGenerateRequest,
  validateRcaGenerateResponse,
  validateRcaReport,
  validateRcaStore,
  type StorageLike,
} from './rca.ts';
import { buildSimulatedRcaResponse } from '../services/rcaService.ts';

function createMemoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map<string, string>(Object.entries(initial || {}));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const SAMPLE_INCIDENT: IncidentRecord = {
  id: 'INC-2026-900',
  title: 'Unauthorized API token exposure from alice@example.com on 10.24.8.15',
  summary:
    'Alert detected Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U in staging logs with key AIzaSyDummyKeyValue1234567890abcd.',
  severity: 'SEV-1',
  status: 'Investigating',
  category: 'Security',
  detectedAt: '2026-12-20',
  owner: 'Narin S.',
  affectedService: 'staging-auth-proxy',
  linkedControlIds: ['CC6.1', 'CC7.3'],
  rawNotes:
    'Call +1-415-555-0199. password=SuperSecretPassword! aws AKIAIOSFODNN7EXAMPLE https://api.example.com/hook?token=abc987xyz -----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA\n-----END RSA PRIVATE KEY-----',
  rawPayload: '{"rawDump":"should-never-leave-client","ssn":"123-45-6789"}',
};

test('sanitizeIncidentForRca strips secrets, tokens, private keys, PII, and rawPayload', () => {
  const sanitized = sanitizeIncidentForRca(SAMPLE_INCIDENT);
  const combined = `${sanitized.title} ${sanitized.summary} ${sanitized.notesExcerpt}`;

  assert.equal('rawPayload' in sanitized, false);
  assert.equal(sanitized.redactionStats.rawPayloadDropped, true);
  assert.ok(sanitized.redactionStats.secretsRedacted >= 5);
  assert.ok(sanitized.redactionStats.piiRedacted >= 3);

  assert.equal(combined.includes('alice@example.com'), false);
  assert.equal(combined.includes('10.24.8.15'), false);
  assert.equal(combined.includes('415-555-0199'), false);
  assert.equal(combined.includes('eyJhbGciOi'), false);
  assert.equal(combined.includes('AIzaSyDummyKey'), false);
  assert.equal(combined.includes('SuperSecretPassword'), false);
  assert.equal(combined.includes('AKIAIOSFODNN7EXAMPLE'), false);
  assert.equal(combined.includes('abc987xyz'), false);
  assert.equal(combined.includes('BEGIN RSA PRIVATE KEY'), false);
  assert.equal(combined.includes('should-never-leave-client'), false);
  assert.ok(combined.includes('[REDACTED_SECRET]'));
  assert.ok(combined.includes('[REDACTED_PII]'));
});

test('validateIncidentRecord rejects bad dates, invalid severity, and strips rawPayload', () => {
  const okRes = validateIncidentRecord(SAMPLE_INCIDENT);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal('rawPayload' in okRes.incident, false);
  }

  const badDate = validateIncidentRecord({ ...SAMPLE_INCIDENT, detectedAt: '2026-02-30' });
  assert.equal(badDate.ok, false);

  const resolvedBeforeDetected = validateIncidentRecord({
    ...SAMPLE_INCIDENT,
    detectedAt: '2026-12-20',
    resolvedAt: '2026-12-19',
  });
  assert.equal(resolvedBeforeDetected.ok, false);

  const badSev = validateIncidentRecord({ ...SAMPLE_INCIDENT, severity: 'SEV-99' });
  assert.equal(badSev.ok, false);
});

test('RCA store load/save handles valid schema, corruption fallback, version mismatch, and quota errors', () => {
  const fallback = createInitialRcaStore();

  // Empty storage uses fallback without warning
  const emptyLoad = loadRcaStore(fallback, createMemoryStorage());
  assert.equal(emptyLoad.recoveredFromFallback, false);
  assert.equal(emptyLoad.store.schemaVersion, RCA_SCHEMA_VERSION);
  assert.equal(emptyLoad.store.incidents.length, fallback.incidents.length);

  // Round-trip save and reload
  const mem = createMemoryStorage();
  const saveRes = saveRcaStore(fallback, mem);
  assert.equal(saveRes.ok, true);
  const reload = loadRcaStore(fallback, mem);
  assert.equal(reload.recoveredFromFallback, false);
  assert.equal(reload.store.incidents[0].id, fallback.incidents[0].id);

  // Corrupt JSON triggers safe fallback recovery
  const corrupt = loadRcaStore(fallback, createMemoryStorage({ [RCA_STORAGE_KEY]: '{not-valid-json' }));
  assert.equal(corrupt.recoveredFromFallback, true);
  assert.ok(corrupt.warning);

  // Wrong schemaVersion triggers fallback
  const wrongVersion = loadRcaStore(
    fallback,
    createMemoryStorage({
      [RCA_STORAGE_KEY]: JSON.stringify({ ...fallback, schemaVersion: 99 }),
    })
  );
  assert.equal(wrongVersion.recoveredFromFallback, true);
  assert.ok(wrongVersion.warning);

  // Quota error is caught safely
  const quotaStorage: StorageLike = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  const quotaRes = saveRcaStore(fallback, quotaStorage);
  assert.equal(quotaRes.ok, false);
  assert.ok(quotaRes.error);

  // Duplicate incident ID rejected by validator
  const dupStore: RcaStoreV1 = {
    schemaVersion: 1,
    incidents: [fallback.incidents[0], { ...fallback.incidents[0] }],
    reports: {},
  };
  assert.equal(validateRcaStore(dupStore).ok, false);
});

test('validateRcaGenerateRequest enforces sanitized payload and rejects rawPayload', () => {
  const sanitized = sanitizeIncidentForRca(SAMPLE_INCIDENT);
  const valid = validateRcaGenerateRequest({
    incident: sanitized,
    controlContext: [
      {
        id: 'CC6.1',
        category: 'Security',
        implementationStatus: 'Implemented',
        evidenceStatus: 'Verified',
      },
    ],
  });
  assert.equal(valid.ok, true);

  const rejectedRaw = validateRcaGenerateRequest({
    incident: { ...sanitized, rawPayload: 'must-not-send' },
  });
  assert.equal(rejectedRaw.ok, false);

  const rejectedDate = validateRcaGenerateRequest({
    incident: { ...sanitized, detectedAt: '2026-13-01' },
  });
  assert.equal(rejectedDate.ok, false);
});

test('buildSimulatedRcaResponse satisfies full report, response, and Markdown contracts', () => {
  const sanitized = sanitizeIncidentForRca(SAMPLE_INCIDENT);
  const simulated = buildSimulatedRcaResponse(sanitized, 'Narin S.', [
    {
      id: 'CC6.1',
      category: 'Security',
      implementationStatus: 'Needs Review',
      evidenceStatus: 'Expired',
    },
  ]);

  assert.equal(simulated.source, 'Demo Simulation');
  assert.equal(validateRcaReport(simulated.report).ok, true);
  assert.equal(validateRcaGenerateResponse(simulated).ok, true);

  // Reject malformed schemaVersion or invalid action due date
  assert.equal(validateRcaReport({ ...simulated.report, schemaVersion: 2 }).ok, false);
  assert.equal(
    validateRcaReport({
      ...simulated.report,
      actionItems: [
        {
          ...simulated.report.actionItems[0],
          dueDate: 'not-a-date',
        },
      ],
    }).ok,
    false
  );

  const md = formatRcaMarkdown(simulated.report, sanitized);
  assert.ok(md.includes(`# Root Cause Analysis — ${sanitized.id}`));
  assert.ok(md.includes('Demo Simulation'));
  assert.ok(md.includes('## 5 Whys Analysis'));
  assert.ok(md.includes('## Corrective Action Items'));
  assert.ok(md.includes('does not constitute official SOC 2 certification'));
});
