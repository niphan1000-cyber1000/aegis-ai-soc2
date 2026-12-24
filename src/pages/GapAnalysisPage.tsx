import React, { useState } from 'react';
import { ScanSearch, Loader2, CheckCircle2, AlertTriangle, CalendarPlus, XCircle } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import { runAiGapAnalysis } from '../services/aiService';
import type { GapFinding, TrustCategory } from '../types/compliance';
import { TRUST_CATEGORIES, generateId } from '../utils/compliance';
import { StatusText, getSeverityTone } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';

export function GapAnalysisPage() {
  const {
    state,
    aiStatus,
    replaceGapFindings,
    updateGapStatus,
    addRisk,
    addTask,
    notify,
  } = useCompliance();

  const [focusCategory, setFocusCategory] = useState<TrustCategory | 'All Applicable'>('All Applicable');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'All' | GapFinding['status']>('All');
  const [dismissTarget, setDismissTarget] = useState<GapFinding | null>(null);
  const [confirmRescanOpen, setConfirmRescanOpen] = useState(false);

  const executeScan = async () => {
    setRunning(true);
    setError(null);
    try {
      const result = await runAiGapAnalysis(state, focusCategory);
      if (result.findings.length === 0) {
        notify('No open gaps detected for the selected category.', 'info');
      } else {
        replaceGapFindings(result.findings, false);
        notify(`Generated ${result.findings.length} draft gap finding(s) (${result.source}).`, 'success');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute gap analysis.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunScan = () => {
    const hasReviewed = state.gaps.some((g) => g.status !== 'Draft');
    if (hasReviewed) {
      setConfirmRescanOpen(true);
      return;
    }
    void executeScan();
  };

  const handleConvertToRisk = (gap: GapFinding) => {
    const scoreMap = {
      Critical: { l: 4 as const, i: 5 as const },
      High: { l: 4 as const, i: 4 as const },
      Medium: { l: 3 as const, i: 3 as const },
      Low: { l: 2 as const, i: 2 as const },
    };
    const dims = scoreMap[gap.severity];
    const due = new Date(Date.now() + gap.targetDays * 86400000).toISOString().slice(0, 10);

    addRisk({
      id: generateId('RSK'),
      title: gap.title,
      description: `${gap.issueSummary} ${gap.potentialRisk}`,
      category: gap.category,
      likelihood: dims.l,
      impact: dims.i,
      owner: gap.suggestedOwner,
      mitigationPlan: gap.remediationSteps.join(' '),
      dueDate: due,
      status: 'Open',
      linkedControlId: gap.linkedControlId,
    });
    updateGapStatus(gap.id, 'Approved as Risk');
  };

  const handleConvertToTask = (gap: GapFinding) => {
    const due = new Date(Date.now() + gap.targetDays * 86400000).toISOString().slice(0, 10);
    addTask({
      id: generateId('TSK'),
      title: `Remediate: ${gap.title}`.slice(0, 90),
      phase: 'Control Remediation',
      owner: gap.suggestedOwner,
      dueDate: due,
      status: 'Not Started',
      description: gap.remediationSteps.join(' '),
    });
    updateGapStatus(gap.id, 'Task Created');
  };

  const visibleFindings = state.gaps.filter(
    (g) => filterStatus === 'All' || g.status === filterStatus
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            AI Gap Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Scan controls, evidence coverage, and active risks to generate draft remediation plans requiring human approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label htmlFor="gap-focus" className="sr-only">Focus category</label>
          <select
            id="gap-focus"
            value={focusCategory}
            onChange={(e) => setFocusCategory(e.target.value as TrustCategory | 'All Applicable')}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="All Applicable">All applicable categories</option>
            {TRUST_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunScan()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
            <span>{running ? 'Analyzing...' : 'Run gap scan'}</span>
          </button>
        </div>
      </div>

      {/* Mode & Human Review Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1f2d45] bg-slate-100/60 dark:bg-[#0b111e] px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
        <span>
          All findings are <strong>draft recommendations requiring human review and approval</strong> before actioning.
        </span>
        <span className="font-mono text-slate-500 dark:text-slate-400">
          Engine: {aiStatus.mode === 'live' ? `Gemini (${aiStatus.model})` : 'Local Demo Simulation'}
        </span>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0f1624] border border-slate-200 dark:border-[#1a2538] w-fit overflow-x-auto max-w-full">
        {(['All', 'Draft', 'Approved as Risk', 'Task Created', 'Dismissed'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilterStatus(tab)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              filterStatus === tab
                ? 'bg-white dark:bg-[#1a2740] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Findings List */}
      {visibleFindings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-12 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">No findings in this view</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Click "Run gap scan" to evaluate current controls and evidence for remediation opportunities.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleFindings.map((gap) => (
            <article
              key={gap.id}
              className="rounded-xl border border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624] p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>{gap.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{gap.category}</span>
                    {gap.linkedControlId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-cyan-700 dark:text-cyan-400">{gap.linkedControlId}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{gap.source}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                    {gap.title}
                  </h3>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <StatusText label={gap.severity} tone={getSeverityTone(gap.severity)} />
                  <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {gap.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Issue Observed</p>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{gap.issueSummary}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Potential Audit & Security Risk</p>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{gap.potentialRisk}</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Suggested Action Plan (Draft — owner: {gap.suggestedOwner}, target: {gap.targetDays} days)
                </p>
                <ol className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {gap.remediationSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="font-mono text-xs text-cyan-600 dark:text-cyan-400 mt-0.5 shrink-0">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {gap.status === 'Draft' ? (
                <div className="pt-3 border-t border-slate-100 dark:border-[#182235] flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleConvertToRisk(gap)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Approve & log risk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConvertToTask(gap)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] transition-colors"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Create timeline task</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissTarget(gap)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Dismiss</span>
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-100 dark:border-[#182235] flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Reviewed — status set to {gap.status}</span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(dismissTarget)}
        title="Dismiss draft gap finding?"
        description={`Mark "${dismissTarget?.title}" as dismissed? You can still review dismissed items under the Dismissed filter tab.`}
        confirmLabel="Dismiss finding"
        danger
        onCancel={() => setDismissTarget(null)}
        onConfirm={() => {
          if (dismissTarget) {
            updateGapStatus(dismissTarget.id, 'Dismissed');
            setDismissTarget(null);
          }
        }}
      />

      <ConfirmModal
        open={confirmRescanOpen}
        title="Replace current gap findings?"
        description="Running a new gap scan replaces the existing list, including findings already marked as reviewed or dismissed."
        confirmLabel="Run new scan"
        onCancel={() => setConfirmRescanOpen(false)}
        onConfirm={() => {
          setConfirmRescanOpen(false);
          void executeScan();
        }}
      />
    </div>
  );
}
