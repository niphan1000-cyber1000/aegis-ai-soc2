# Aegis AI — SOC 2 Command Center

An enterprise-grade SOC 2 readiness and compliance management dashboard built for IT, Security, Cloud Infrastructure, GRC teams, and internal auditors.

> **Important Disclaimer:** This application is an internal readiness management tool and demonstration MVP. It is **not** an official SOC 2 certification platform, does **not** guarantee audit passage, and stores demonstration data only in browser `localStorage`. Do **not** upload real confidential audit evidence, secrets, or sensitive personal data into the demo workspace.

## Core Modules

1. **Overview (Executive Dashboard):** Live Readiness Score, control counts, pending/expiring evidence alerts, open risks, critical gaps, readiness trend chart, Trust Services breakdown, activity feed, and upcoming deadlines.
2. **Trust Services:** Progress, ownership, evidence coverage, and gap summaries across Security (CC), Availability (A), Processing Integrity (PI), Confidentiality (C), and Privacy (P).
3. **Control Library:** Searchable, filterable control inventory with full CRUD, detail drawer, and live score recalculation.
4. **Evidence Vault:** Metadata inventory, linked controls, collection/expiration dates, 30-day expiry warnings, review statuses, and safe file metadata logging.
5. **AI Gap Analysis:** Analyzes live workspace controls, evidence, and risks to produce draft remediation recommendations requiring human approval, with one-click conversion to Risk Register items or Audit Timeline tasks.
6. **Risk Register:** Likelihood × Impact (1–25) scoring, interactive 5×5 heatmap filtering, and full CRUD.
7. **Policy Generator:** Editable draft templates for 6 core SOC 2 policies (Information Security, Access Control, Incident Response, Change Management, Vendor Management, Backup & DR) with copy and Markdown/print export.
8. **Audit Timeline:** Milestones, owners, phase tracking, visual timeline progress, overdue indicators, and full CRUD.
9. **Report Center:** Preview and export Readiness Summary, Control Gap Report, Evidence Coverage Report, and Risk Register Report as safe CSV (RFC 4180 + formula-injection neutralized) or print-friendly PDF view.
10. **Settings & Aegis Copilot:** Organization profile, audit target date, Trust Services scoping toggles, Dark/Light theme toggle, JSON import/export backup, Demo Data Reset, and slide-over **Aegis Copilot**.

## Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, Recharts, `react-router-dom` (`HashRouter` for zero-404 GitHub Pages routing).
- **Backend Abstraction (Optional for Live AI):** `server.ts` (Express + `@google/genai` `ai.interactions.create` using `gemini-helium`).
  - `/api/ai/status` — reports whether server-side Gemini is configured.
  - `/api/ai/copilot` — grounded multi-turn compliance assistant.
  - `/api/ai/gap-analysis` — structured JSON gap analysis.
  - `/api/ai/policy-draft` — tailored policy Markdown drafts.
- **Static Demo Fallback:** When deployed to GitHub Pages (no backend server) or when `GEMINI_API_KEY` is not set, AI features transparently switch to a clearly labeled **Demo Simulation** mode derived from your actual client-side workspace state.

## Security Safeguards

- API keys are never bundled into frontend code or committed to Git.
- No API key entry UI is exposed in the browser.
- All user-generated text and AI responses are rendered safely via React JSX without `dangerouslySetInnerHTML`.
- CSV exports escape quotes and neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`).
- JSON imports validate schema structure and file size limits before updating state.

## Local Development

```bash
npm install
npm test      # Run unit tests for readiness scoring, risk math, expiration & CSV safety
npm run dev   # Starts Express + Vite middleware on http://localhost:3000
```

To enable live server-side Gemini responses locally, create a `.env` file based on `.env.example`:

```bash
GEMINI_API_KEY="YOUR_KEY"
```

## GitHub Pages Deployment

This repository includes `.github/workflows/deploy.yml` configured for repository base path `/aegis-ai-soc2/` using `HashRouter`.

1. Push to the `main` branch of a repository named `aegis-ai-soc2` (or update `VITE_BASE_PATH` in `.github/workflows/deploy.yml` to match your repository name).
2. In GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The workflow runs unit tests, builds `./dist`, and deploys automatically.
4. Note: Because GitHub Pages is static hosting, Aegis Copilot, AI Gap Analysis, and Policy Drafting run in clearly labeled **Demo Simulation** mode unless you host `server.ts` on a separate backend service (e.g., Cloud Run).

## Roadmap

- `v0.1.0` — Executive Dashboard, Navigation, Seed Data
- `v0.2.0` — Control Library & Evidence Vault CRUD
- `v0.3.0` — Risk Register Heatmap & AI Gap Analysis
- `v0.4.0` — Aegis Copilot & Policy Generator
- `v0.5.0` — Report Center, Safe CSV/Print Export & Unit Tests
- `v1.0.0` — Production Auth, Database Persistence & Encrypted Object Storage
