import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  Copy,
  Download,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import { useRca } from '../context/RcaContext';
import { generateIncidentRca } from '../services/rcaService';
import { formatRcaMarkdown, sanitizeIncidentForRca } from '../utils/rca';
import { formatShortDate } from '../utils/compliance';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { StatusText } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';
import { RcaModeBadge } from '../components/rca/RcaModeBadge';
import { RcaTimelineSection } from '../components/rca/RcaTimelineSection';
import { RcaFiveWhysSection } from '../components/rca/RcaFiveWhysSection';
import { RcaActionItemsSection } from '../components/rca/RcaActionItemsSection';

export function IncidentRcaPage() {
  const { id } = useParams<{ id: string }>();
  const incidentId = decodeURIComponent(id || '');
  const { state, aiStatus, notify } = useCompliance();
  const { store, saveReport, getReportForIncident } = useRca();

  const incident = store.incidents.find((inc) => inc.id === incidentId);
  const report = incident ? getReportForIncident(incident.id) : undefined;

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(false);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);

  const sanitizationPreview = useMemo(
    () => (incident ? sanitizeIncidentForRca(incident).redactionStats : null),
    [incident]
  );

  const exportedMarkdown = useMemo(() => {
    if (!incident || !report) return '';
    return formatRcaMarkdown(report, incident);
  }, [incident, report]);

  const executeGenerate = async () => {
    if (!incident) return;
    setGenerating(true);
    setError(null);
    try {
      const response = await generateIncidentRca(incident, state);
      saveReport(response.report);
      notify(
        `RCA report generated (${response.source === 'Live Gemini' ? 'Gemini AI' : 'Demo Simulation'}).`,
        'success'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate RCA report.');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateClick = () => {
    if (report) {
      setConfirmRegenerateOpen(true);
      return;
    }
    void executeGenerate();
  };

  const handleCopyMarkdown = async () => {
    if (!exportedMarkdown) return;
    try {
      await navigator.clipboard.writeText(exportedMarkdown);
      notify('RCA Markdown copied to clipboard.', 'success');
    } catch {
      notify('Clipboard access unavailable. Use Download .md instead.', 'error');
    }
  };

  const handleDownloadMarkdown = () => {
    if (!incident || !exportedMarkdown) return;
    const blob = new Blob([exportedMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${incident.id.toLowerCase()}-rca-report.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('Downloaded RCA Markdown report.', 'success');
  };

  if (!incident) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-10 text-center space-y-4">
        <p className="text-base font-semibold text-slate-900 dark:text-white">
          Incident not found
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No incident record matched ID <span className="font-mono">{incidentId || '—'}</span>.
        </p>
        <Link
          to="/incidents"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Incidents</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Action Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Incidents</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400">
              {incident.id}
            </span>
            <StatusText label={incident.severity} tone={incident.severity === 'SEV-1' ? 'rose' : incident.severity === 'SEV-2' ? 'amber' : 'cyan'} />
            <StatusText label={incident.status} tone={incident.status === 'Resolved' || incident.status === 'Closed' ? 'emerald' : 'amber'} />
            {report ? (
              <RcaModeBadge source={report.source} model={report.model} />
            ) : (
              <RcaModeBadge
                source={aiStatus.mode === 'live' ? 'Live Gemini' : 'Demo Simulation'}
                model={aiStatus.mode === 'live' ? aiStatus.model : undefined}
              />
            )}
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {incident.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Service: <span className="font-mono text-slate-700 dark:text-slate-300">{incident.affectedService}</span> · Owner: {incident.owner} · Detected: {formatShortDate(incident.detectedAt)} · Controls:{' '}
            <span className="font-mono text-cyan-700 dark:text-cyan-400">
              {incident.linkedControlIds.join(', ') || 'None'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {report && (
            <>
              <button
                type="button"
                onClick={() => void handleCopyMarkdown()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131d31] transition-colors whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy .md</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131d31] transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .md</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateClick}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white transition-colors whitespace-nowrap"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : report ? (
              <RefreshCw className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {generating ? 'Analyzing...' : report ? 'Regenerate RCA' : 'Generate RCA'}
            </span>
          </button>
        </div>
      </div>

      {/* Sanitization Safeguard Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>
            Client-side sanitization runs before every analysis: secrets, tokens, private keys, emails, IPv4 addresses, and raw payloads are stripped.
          </span>
        </div>
        {sanitizationPreview && (
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Redacted: {sanitizationPreview.secretsRedacted} secret(s), {sanitizationPreview.piiRedacted} PII item(s)
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/30 p-4 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">RCA generation failed</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {!report ? (
        <section className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-8 text-center space-y-4">
          <div className="space-y-1 max-w-xl mx-auto">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Ready to generate Root Cause Analysis
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Produces a versioned (<span className="font-mono">schemaVersion: 1</span>) RCA draft with Summary & Hypothesis, Evidence Timeline, 5 Whys & Contributing Factors, verifiable Corrective Action Items, and a downloadable Markdown report.
            </p>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Current mode:{' '}
            <strong>
              {aiStatus.mode === 'live'
                ? `Gemini AI (${aiStatus.model})`
                : 'Demo Simulation (no backend AI key configured)'}
            </strong>
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={() => void executeGenerate()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{generating ? 'Generating RCA...' : 'Generate RCA draft'}</span>
          </button>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Summary & Hypothesis */}
          <section
            aria-labelledby="rca-summary-heading"
            className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 id="rca-summary-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                Summary & Root Cause Hypothesis
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <StatusText
                  label={`Confidence: ${report.confidence}`}
                  tone={report.confidence === 'High' ? 'emerald' : report.confidence === 'Medium' ? 'cyan' : 'amber'}
                />
                <span className="font-mono">v{report.schemaVersion}</span>
                <span className="font-mono">
                  Criteria: {report.soc2Criteria.join(', ') || 'Pending'}
                </span>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {report.summary}
            </p>

            <div className="rounded-lg border border-cyan-500/30 bg-cyan-50/50 dark:bg-cyan-950/20 p-4 space-y-1.5">
              <p className="text-xs font-semibold text-cyan-800 dark:text-cyan-300">
                Primary Hypothesis
              </p>
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                {report.primaryHypothesis}
              </p>
            </div>

            {report.secondaryHypotheses.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Secondary Hypotheses to Validate
                </p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {report.secondaryHypotheses.map((hyp, idx) => (
                    <li key={idx}>{hyp}</li>
                  ))}
                </ul>
              </div>
            )}

            {report.limitations.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-[#182235] space-y-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Review Limitations
                </p>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {report.limitations.map((lim, idx) => (
                    <li key={idx}>{lim}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Evidence Timeline */}
          <RcaTimelineSection
            events={report.timeline}
            onChange={(nextTimeline) => saveReport({ ...report, timeline: nextTimeline })}
          />

          {/* 5 Whys & Contributing Factors */}
          <RcaFiveWhysSection
            fiveWhys={report.fiveWhys}
            contributingFactors={report.contributingFactors}
          />

          {/* Action Items Tracker */}
          <RcaActionItemsSection
            items={report.actionItems}
            defaultOwner={incident.owner}
            controlOptions={state.controls.map((c) => c.id)}
            onChange={(nextActions) => saveReport({ ...report, actionItems: nextActions })}
          />

          {/* Markdown Report Preview */}
          <section className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Markdown Report Preview
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMarkdownPreview((v) => !v)}
                className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
              >
                {showMarkdownPreview ? 'Hide preview' : 'Show preview'}
              </button>
            </div>
            {showMarkdownPreview && (
              <div className="rounded-lg border border-slate-200 dark:border-[#1a2538] bg-slate-50/70 dark:bg-[#0b111e] p-4 max-h-[420px] overflow-y-auto">
                <SafeMarkdown content={exportedMarkdown} />
              </div>
            )}
          </section>
        </div>
      )}

      <ConfirmModal
        open={confirmRegenerateOpen}
        title="Regenerate RCA report?"
        description="Regenerating replaces the current draft sections (timeline, 5 Whys, factors, and action items) with a fresh sanitized analysis."
        confirmLabel="Regenerate"
        onCancel={() => setConfirmRegenerateOpen(false)}
        onConfirm={() => {
          setConfirmRegenerateOpen(false);
          void executeGenerate();
        }}
      />
    </div>
  );
}
