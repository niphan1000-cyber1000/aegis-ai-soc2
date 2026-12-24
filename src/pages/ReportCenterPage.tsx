import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import {
  buildCsvDocument,
  calculateCategorySummaries,
  calculateRiskScore,
  formatShortDate,
  getEvidenceExpirationState,
  getRiskLevel,
} from '../utils/compliance';

type ReportKey = 'readiness' | 'gaps' | 'evidence' | 'risks';

const REPORTS: Array<{ key: ReportKey; label: string; description: string }> = [
  { key: 'readiness', label: 'Readiness Summary', description: 'Category-level readiness scores and evidence coverage.' },
  { key: 'gaps', label: 'Control Gap Report', description: 'Controls requiring implementation or verified evidence.' },
  { key: 'evidence', label: 'Evidence Coverage Report', description: 'Artifact ownership, linked controls, and expiration states.' },
  { key: 'risks', label: 'Risk Register Report', description: 'Likelihood, impact, computed scores, and mitigation status.' },
];

export function ReportCenterPage() {
  const { state, effectiveControls, metrics, notify } = useCompliance();
  const [selected, setSelected] = useState<ReportKey>('readiness');

  const categorySummaries = useMemo(
    () =>
      calculateCategorySummaries(
        state.controls,
        state.profile.applicableCategories,
        state.evidence
      ),
    [state.controls, state.profile.applicableCategories, state.evidence]
  );

  const reportPayload = useMemo(() => {
    if (selected === 'readiness') {
      return {
        title: 'SOC 2 Readiness Summary Report',
        fileName: 'aegis-readiness-summary.csv',
        headers: ['Category', 'Code', 'In Scope', 'Total Controls', 'Implemented', 'Open Gaps', 'Readiness %', 'Evidence %'],
        rows: categorySummaries.map((c) => [
          c.category,
          c.code,
          c.applicable ? 'Yes' : 'No',
          c.totalControls,
          c.implemented,
          c.openGaps,
          c.readinessPercent,
          c.evidenceCoveragePercent,
        ]),
      };
    }
    if (selected === 'gaps') {
      const gapControls = effectiveControls.filter(
        (c) =>
          state.profile.applicableCategories.includes(c.category) &&
          (c.implementationStatus !== 'Implemented' || c.evidenceStatus !== 'Verified')
      );
      return {
        title: 'Control Gap Report',
        fileName: 'aegis-control-gap-report.csv',
        headers: ['Control ID', 'Control Name', 'Category', 'Priority', 'Owner', 'Implementation', 'Evidence', 'Last Reviewed'],
        rows: gapControls.map((c) => [
          c.id,
          c.name,
          c.category,
          c.priority,
          c.owner,
          c.implementationStatus,
          c.evidenceStatus,
          c.lastReviewed,
        ]),
      };
    }
    if (selected === 'evidence') {
      return {
        title: 'Evidence Coverage & Expiration Report',
        fileName: 'aegis-evidence-coverage.csv',
        headers: ['Evidence ID', 'Title', 'File Name', 'Linked Controls', 'Owner', 'Collected', 'Expiration', 'Expiry State', 'Review Status'],
        rows: state.evidence.map((e) => [
          e.id,
          e.title,
          e.fileName,
          e.linkedControlIds.join('; '),
          e.owner,
          e.collectionDate,
          e.expirationDate,
          getEvidenceExpirationState(e),
          e.reviewStatus,
        ]),
      };
    }
    return {
      title: 'Risk Register Report',
      fileName: 'aegis-risk-register.csv',
      headers: ['Risk ID', 'Title', 'Category', 'Likelihood', 'Impact', 'Score', 'Level', 'Owner', 'Due Date', 'Status', 'Mitigation Plan'],
      rows: state.risks.map((r) => {
        const score = calculateRiskScore(r.likelihood, r.impact);
        return [
          r.id,
          r.title,
          r.category,
          r.likelihood,
          r.impact,
          score,
          getRiskLevel(score),
          r.owner,
          r.dueDate,
          r.status,
          r.mitigationPlan,
        ];
      }),
    };
  }, [selected, categorySummaries, effectiveControls, state.evidence, state.risks, state.profile.applicableCategories]);

  const handleExportCsv = () => {
    const csv = buildCsvDocument(reportPayload.headers, reportPayload.rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = reportPayload.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(`Exported ${reportPayload.fileName}`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Report Center
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Generate formula-safe CSV exports and print-ready PDF views from live workspace data.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {REPORTS.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setSelected(r.key)}
            className={`text-left rounded-xl border p-4 transition-colors ${
              selected === r.key
                ? 'border-cyan-500/50 bg-cyan-50/70 dark:bg-cyan-500/10'
                : 'border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] hover:border-slate-300 dark:hover:border-[#2a3b58]'
            }`}
          >
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.label}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{r.description}</p>
          </button>
        ))}
      </div>

      {/* Print-Friendly Report Preview Surface */}
      <section className="print-surface rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#182235]">
          <div>
            <p className="text-xs font-mono text-cyan-600 dark:text-cyan-400 print-text-muted">
              Aegis AI — SOC 2 Command Center
            </p>
            <h3 className="mt-1 text-xl font-semibold text-slate-900 dark:text-white print-text-dark">
              {reportPayload.title}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 print-text-muted">
              {state.profile.name} · {state.profile.framework} · Target audit {formatShortDate(state.profile.auditTargetDate)}
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 print-text-muted sm:text-right">
            <p>Internal Estimate: {metrics.readinessScore}%</p>
            <p>Verified evidence: {metrics.evidenceCoveragePercent}%</p>
            <p>Generated: {formatShortDate(new Date().toISOString().slice(0, 10))}</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1a2538] text-slate-500 dark:text-slate-400 print-text-muted">
                {reportPayload.headers.map((h) => (
                  <th key={h} className="py-2.5 px-3 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#182235]">
              {reportPayload.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportPayload.headers.length} className="py-8 text-center text-slate-500">
                    No records available for this report.
                  </td>
                </tr>
              ) : (
                reportPayload.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-2.5 px-3 text-slate-700 dark:text-slate-300 print-text-dark ${
                          typeof cell === 'number' ? 'font-mono tabular-nums' : ''
                        }`}
                      >
                        {String(cell)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="pt-3 border-t border-slate-100 dark:border-[#182235] text-[11px] text-slate-400 dark:text-slate-500 print-text-muted">
          Demonstration report generated from sample workspace data. This output is intended solely for internal readiness planning and does not constitute an official SOC 2 report, certification, or auditor opinion.
        </p>
      </section>
    </div>
  );
}
