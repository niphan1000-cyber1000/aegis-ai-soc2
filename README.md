# Aegis AI — SOC 2 Command Center

An enterprise-style SOC 2 readiness planning and compliance workspace built for IT, Security, Cloud Infrastructure, and GRC teams.

> **Explicit Non-Certification Disclaimer:** Aegis AI is an **internal readiness planning tool and demonstration application only**. It is **not** a SOC 2 certification platform, does **not** perform independent attestation, and does **not** constitute audit assurance or a guarantee of passing a SOC 2 Type I or Type II examination. All readiness scores are **internal planning estimates**.

## Architecture

```text
+----------------------------------+        HTTPS (Optional)        +-----------------------------------+
|  Static Frontend (React 19 SPA)  | -----------------------------> |  Optional Backend (server.ts)     |
|  GitHub Pages (/aegis-ai-soc2/)  |   VITE_API_BASE_URL + Bearer   |  Node / Express / Cloud Run       |
|  HashRouter + Tailwind CSS v4    | <----------------------------- |  CORS Allowlist + Rate Limiting   |
|  Browser localStorage Workspace  |      Structured JSON / MD      |  Auth/RBAC + Timeouts + Validation|
+----------------------------------+                                +-----------------+-----------------+
                |                                                                     |
                | No backend / unconfigured                                           | @google/genai
                v                                                                     v
+----------------------------------+                                +-----------------------------------+
|  Clearly Labeled Demo Simulation |                                |  Google Gemini API                |
|  Derived from sanitized local    |                                |  Model via GEMINI_MODEL env var   |
|  workspace metadata only         |                                |  Server-side GEMINI_API_KEY only  |
+----------------------------------+                                +-----------------------------------+
```

- **Frontend (`src/`):** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, Recharts, and `react-router-dom` `HashRouter` for zero-404 routing under GitHub Pages subpaths.
- **Persistence:** Client-side `localStorage` with complete runtime schema validation on import/load, automatic Controls-to-Evidence synchronization, and real monthly readiness snapshots.
- **Backend (`server.ts`):** Express API implementing `/api/ai/status`, `/api/ai/copilot`, `/api/ai/gap-analysis`, `/api/ai/policy-draft`, and `/api/rca/generate`. Enforces server-side API keys, configurable model selection, CORS allowlisting, optional Bearer auth + role checks, sliding-window rate limiting, request timeouts, strict input validation, and safe error handling.

## Core Modules

1. **Overview:** Internal readiness planning estimate, verified/missing/expired evidence counts, open & critical risks, critical control gaps, real saved readiness trend history, Trust Services breakdown, activity feed, and upcoming deadlines.
2. **Trust Services:** Progress, ownership, verified evidence coverage, and gap summaries across Security (`CC`), Availability (`A`), Processing Integrity (`PI`), Confidentiality (`C`), and Privacy (`P`).
3. **Control Library:** Searchable/filterable control inventory with CRUD, duplicate ID prevention, live derived evidence status (read-only), linked evidence inspector, and cascading cleanup confirmation on deletion.
4. **Evidence Vault:** Metadata inventory with multi-control checkbox linking, full edit modal, collection/expiration date validation, 30-day expiry warnings, automatic exclusion of expired items from verified coverage, and review status tracking.
5. **Incidents & RCA (`#/incidents`, `#/incidents/:id/rca`):** Security incident register mapped to SOC 2 controls with versioned (`schemaVersion: 1`) Root Cause Analysis reports — Summary & Hypothesis, Evidence Timeline, 5 Whys & Contributing Factors, verifiable Action Items tracker, `Gemini AI` vs `Demo Simulation` badge, and Copy/Download `.md` export.
6. **AI Gap Analysis:** Analyzes sanitized workspace control/risk metadata (no evidence file names, sizes, or notes) to generate draft findings requiring human approval, with confirmation prompts before discarding or replacing findings.
7. **Risk Register:** Likelihood × Impact (`1–25`) scoring, interactive 5×5 heatmap filtering, optional control linkage, and full CRUD.
8. **Policy Generator:** Editable draft templates for 6 core SOC 2 policies (`Information Security`, `Access Control`, `Incident Response`, `Change Management`, `Vendor Management`, `Backup & DR`) with copy and Markdown/print export.
9. **Audit Timeline:** Milestones, owners, phase tracking, overdue indicators, and full CRUD with ISO date validation.
10. **Report Center:** Live preview and export for Readiness Summary, Control Gap, Evidence Coverage, and Risk Register reports as RFC 4180 CSV (formula-injection protected) or print-friendly view.
11. **Settings & Aegis Copilot:** Organization profile, audit target date, Trust Services scoping, Dark/Light theme, schema-validated JSON backup/import (with confirmation modal), Demo Reset, AI backend status indicator, and slide-over **Aegis Copilot**.

## Incident Response RCA Architecture & Security Boundaries

```text
Incident Record (#/incidents/:id/rca)
   |
   v
sanitizeIncidentForRca()  -- strips API keys, Bearer/JWT tokens, private keys,
   |                         key=value secrets, query secrets, emails, IPv4, phones, rawPayload
   v
Dual-Mode Dispatch (src/services/rcaService.ts)
   |-- Backend configured & reachable --> POST /api/rca/generate (CORS, auth/RBAC, rate limit, timeout)
   |                                        --> @google/genai (strict JSON schema, store: false)
   |                                        --> returns validated { report, markdown, source: 'Live Gemini', model }
   |-- Static GitHub Pages (404 HTML / network miss) or 503 AI_NOT_CONFIGURED
   |                                  --> local Demo Simulation (clearly labeled amber badge)
   |-- HTTP 401/403/429/500/502/504   --> surfaced transparently (never masked as Demo Simulation)
   v
Dedicated localStorage Store: aegis_ai_rca_store_v1 (schemaVersion: 1)
   (Isolated from aegis_ai_soc2_demo_state_v1; safe JSON/quota/version recovery)
```

- **Storage isolation:** Incidents and RCA reports live exclusively in `aegis_ai_rca_store_v1` so the primary SOC 2 compliance workspace (`aegis_ai_soc2_demo_state_v1`) is never altered or migrated unexpectedly.
- **Strict request/response contracts:** Both client and server validate `schemaVersion: 1`, reject `rawPayload` fields on `POST /api/rca/generate`, enforce ISO dates and enum values, and render Markdown previews safely through `SafeMarkdown` (no `dangerouslySetInnerHTML`).
- **Sanitization scope note:** Client-side regex redaction is defense-in-depth and cannot detect every proprietary secret format or indirect PII — never paste live credentials, customer records, or confidential forensic dumps into the browser workspace.

## Demo Simulation vs Live Gemini AI

| Aspect | Demo Simulation (GitHub Pages / no backend) | Live Gemini AI (`server.ts` configured) |
| --- | --- | --- |
| **API key required** | No | Yes (`GEMINI_API_KEY`, server-side only) |
| **Badge in UI** | Amber `Demo Simulation` badge | Emerald `Live Gemini` badge |
| **Data processed** | Local sanitized control/risk metadata | Sanitized control/risk metadata sent over HTTPS to backend |
| **Evidence privacy** | Notes, file names, and file sizes are never used in prompts | Notes, file names, and file sizes are stripped before requests leave the browser |
| **Failure behavior** | Deterministic local synthesis | HTTP `401`/`403`/`429`/`500`/`502`/`504` errors are surfaced transparently and are **never** silently converted into mock successes |
| **Limitations** | Template-driven guidance; not contextually reasoned by an LLM | Requires a hosted Node backend, valid API key, CORS allowlist, and auth configuration |

Fallback to `Demo Simulation` happens **only** when no separate `VITE_API_BASE_URL` is configured and the app encounters a static-hosting same-origin 404/network miss or explicit server response `503 AI_NOT_CONFIGURED`.

## Compliance Scoring Methodology

Readiness metrics are **internal planning estimates** calculated strictly from live linked evidence records — never from unbacked manual claims.

### 1. Effective Evidence Status (Derived per Control)

For every control, linked evidence records in the Evidence Vault are evaluated against the reference date (default: today):

1. **Verified (`1.0`):** At least one linked record has `reviewStatus === 'Approved'` and more than 30 days remaining until `expirationDate`.
2. **Expiring Soon (`0.6`):** No valid approved record, but at least one linked record has `reviewStatus === 'Approved'` and `0–30` days remaining.
3. **Pending Review (`0.5`):** No approved unexpired record, but at least one unexpired record has `reviewStatus === 'Pending Review'`.
4. **Expired (`0.0`):** No valid or pending record, and at least one linked record is expired (by `reviewStatus === 'Expired'` or past `expirationDate`).
5. **Missing (`0.0`):** No linked records, or only `Rejected` records.

Expired evidence is automatically excluded from verified evidence coverage and pending review counts, and flags `Critical` controls as critical gaps.

### 2. Weighted Control & Overall Readiness Score

Each in-scope control receives a weighted score:

- **Implementation Status (`70%`):** `Implemented = 1.0`, `Needs Review = 0.65`, `In Progress = 0.5`, `Not Started = 0.0`
- **Effective Evidence Status (`30%`):** `Verified = 1.0`, `Expiring Soon = 0.6`, `Pending Review = 0.5`, `Expired = 0.0`, `Missing = 0.0`

`Readiness Estimate = round(average(controlScore) × 100)` across controls whose Trust Category is enabled in **Settings**.

### 3. Readiness Trend Snapshots

The Overview chart plots real saved monthly snapshots (`YYYY-MM` `periodKey`, retaining up to 12 months). Updating controls, evidence, scope, or importing backups updates the current month's snapshot automatically without fabricating historical improvements.

## Environment Variables

Copy `.env.example` to `.env` for local development. Never commit `.env` or place private secrets in `VITE_*` variables.

### Server-side (`server.ts` — Never Exposed to Browser)

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | *(empty)* | Google Gemini API key. Leave empty to stay in Demo Simulation mode. |
| `GEMINI_MODEL` | `gemini-helium` | Gemini model alias used by `ai.interactions.create`. |
| `AI_API_TOKEN` | *(empty)* | Bearer token required for live `POST /api/ai/*` endpoints. Required in production unless `ALLOW_UNAUTHENTICATED_AI="true"`. |
| `AI_ALLOWED_ROLES` | *(empty)* | Optional comma-separated role allowlist checked against `X-User-Role` header (e.g., `admin,security_lead,grc_analyst`). |
| `ALLOW_UNAUTHENTICATED_AI` | `false` | Set to `true` only for isolated private internal deployments without `AI_API_TOKEN`. |
| `ALLOWED_ORIGINS` | *(empty)* | Comma-separated CORS origin allowlist (e.g., `https://your-username.github.io`). Wildcard `*` is rejected. |
| `AI_RATE_LIMIT_MAX` | `20` | Max AI requests per client/IP per window. |
| `AI_RATE_LIMIT_WINDOW_MS` | `60000` | Sliding rate-limit window duration in milliseconds. |
| `AI_REQUEST_TIMEOUT_MS` | `25000` | Timeout in milliseconds for upstream Gemini calls (`504` on timeout). |
| `TRUST_PROXY` | `false` | Set to `true` behind trusted reverse proxies (e.g., Cloud Run) for accurate client IP rate limiting. |
| `APP_URL` | *(empty)* | Public URL of the backend/app (automatically added to allowed CORS origins). |

### Frontend Build-Time (Public, Non-Secret Only)

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | *(empty)* | Optional base URL of a separately hosted `server.ts` backend (e.g., `https://aegis-api.example.com`). |
| `VITE_BASE_PATH` | `/` locally, `/aegis-ai-soc2/` in CI | Vite subpath base for GitHub Pages static assets. |

## Local Development & Verification

This repository is standardized on **`npm`** with a committed `package-lock.json`.

```bash
npm ci        # Clean reproducible install
npm run lint  # TypeScript check (tsc --noEmit)
npm test      # Unit tests (evidence lifecycle, scoring, validation, CSV safety)
npm run build # Production frontend bundle
npm run dev   # Express + Vite middleware on http://localhost:3000
```

## GitHub Pages Deployment (Static Frontend)

1. Ensure `package-lock.json` is committed alongside `package.json`.
2. Ensure the repository name matches `VITE_BASE_PATH` in `.github/workflows/deploy.yml` (default: `/aegis-ai-soc2/`). If you fork or rename the repo, update `VITE_BASE_PATH` accordingly.
3. Push to the `main` branch.
4. In GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
5. The workflow runs with least-privilege permissions (`contents: read` on `build`; `pages: write` and `id-token: write` on `deploy`), executing `npm ci`, `npm run lint`, `npm test`, and `npm run build` before publishing `./dist`.
6. Optional: set `VITE_API_BASE_URL` as a GitHub Actions Repository Variable (`vars.VITE_API_BASE_URL`) and pass it into the `Build static bundle for GitHub Pages` step if connecting to a separately hosted backend.

## Optional Backend Deployment Requirements (`server.ts`)

If you want Live Gemini AI on your GitHub Pages deployment, deploy `server.ts` separately (for example, Cloud Run, Render, Fly.io, or a Node 22 VM):

- Run with `NODE_ENV=production` and `npm start` (`node server.ts`).
- Set `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_API_TOKEN`, and `ALLOWED_ORIGINS` (set to your exact GitHub Pages origin, e.g. `https://<username>.github.io`, **without** a trailing slash or subpath).
- Set `TRUST_PROXY=true` when behind a reverse proxy/load balancer.
- Use HTTPS exclusively and verify `/api/ai/status` returns `{ "configured": true, "authRequired": true }`.
- Note: Do **not** embed `AI_API_TOKEN` inside frontend build variables (`VITE_*`). In production, place an identity-aware proxy or user login session layer in front of the backend to issue per-user short-lived tokens.

## Security Limitations

- **No multi-user auth or database in static mode:** Workspace data lives only in each browser's `localStorage` without server-side encryption, RBAC, or audit-grade immutable logs.
- **Do not store real confidential data in demo mode:** Avoid pasting secrets, credentials, personal data, or proprietary audit artifacts into the browser demo workspace.
- **Shared Bearer token limitation:** `AI_API_TOKEN` is suitable for single-team internal/service-to-service testing, not enterprise multi-tenant SSO/IdP access control.
- **In-memory rate limiter:** The server's sliding-window rate limiter resets on process restart and does not coordinate across multiple horizontally scaled instances (use Redis or an API gateway in production).
- **Client-side validation is defense-in-depth only:** Always enforce authorization and validation server-side on any production backend.
