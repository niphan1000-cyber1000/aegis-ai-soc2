import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import { calculateCategorySummaries } from '../utils/compliance';
import { StatusText } from '../components/StatusText';
import type { TrustCategory } from '../types/compliance';

const CATEGORY_DESCRIPTIONS: Record<TrustCategory, string> = {
  Security:
    'Common Criteria (CC) protecting systems and data against unauthorized access, disclosure, and logical or physical threats.',
  Availability:
    'Ensures systems remain operational and usable as committed, including capacity planning, encrypted backups, and DR testing.',
  'Processing Integrity':
    'Confirms system processing is complete, valid, accurate, timely, and authorized with reconciliation checks.',
  Confidentiality:
    'Protects information designated as confidential through classification, encryption at rest/in transit, and retention controls.',
  Privacy:
    'Governs collection, use, retention, disclosure, and deletion of personal information aligned with privacy commitments.',
};

export function TrustServicesPage() {
  const { state, updateProfile, openCopilot } = useCompliance();
  const navigate = useNavigate();

  const summaries = useMemo(
    () =>
      calculateCategorySummaries(
        state.controls,
        state.profile.applicableCategories,
        state.evidence
      ),
    [state.controls, state.profile.applicableCategories, state.evidence]
  );

  const toggleCategory = (category: TrustCategory) => {
    if (category === 'Security') return; // Security (Common Criteria) is mandatory for SOC 2
    const exists = state.profile.applicableCategories.includes(category);
    const next = exists
      ? state.profile.applicableCategories.filter((c) => c !== category)
      : [...state.profile.applicableCategories, category];
    updateProfile({ applicableCategories: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Trust Services Categories
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage applicable SOC 2 Trust Services Criteria scope, evidence coverage, control ownership, and open gaps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCopilot('Explain how to choose which SOC 2 Trust Services Categories apply to our organization.')}
          className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] transition-colors whitespace-nowrap shrink-0"
        >
          Scoping guidance
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {summaries.map((item) => (
          <div
            key={item.category}
            className={`rounded-xl border p-6 flex flex-col justify-between transition-colors ${
              item.applicable
                ? 'border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624]'
                : 'border-slate-200/70 dark:border-[#152033] bg-slate-100/60 dark:bg-[#0b111d] opacity-80'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>Criteria {item.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.totalControls} controls</span>
                  </div>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                    {item.category}
                  </h3>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusText
                    label={item.applicable ? 'In Scope' : 'Out of Scope'}
                    tone={item.applicable ? 'cyan' : 'slate'}
                  />
                  {item.category !== 'Security' && (
                    <button
                      type="button"
                      onClick={() => toggleCategory(item.category)}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 underline underline-offset-2 whitespace-nowrap"
                    >
                      {item.applicable ? 'Exclude' : 'Include'}
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {CATEGORY_DESCRIPTIONS[item.category]}
              </p>

              {/* Progress Metrics */}
              <div className="mt-5 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 dark:text-slate-400">Readiness Estimate (Internal)</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                      {item.readinessPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1a2538] overflow-hidden">
                    <div
                      className="h-full bg-cyan-500 transition-all duration-300"
                      style={{ width: `${item.readinessPercent}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 dark:text-slate-400">Verified Evidence Coverage</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                      {item.evidenceCoveragePercent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1a2538] overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${item.evidenceCoveragePercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Clean Metric Strip */}
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-[#182235] grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Implemented</span>
                  <span className="font-mono tabular-nums text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    {item.implemented}/{item.totalControls}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Open Gaps</span>
                  <span
                    className={`font-mono tabular-nums text-sm font-semibold ${
                      item.openGaps > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.openGaps}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Owners</span>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-200 truncate block">
                    {item.owners.length > 0 ? `${item.owners.length} assigned` : 'None'}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 truncate">
                {item.owners.length > 0 ? item.owners.join(', ') : 'Assign owners in Control Library'}
              </span>
              <button
                type="button"
                onClick={() => navigate(`/controls?category=${encodeURIComponent(item.category)}`)}
                className="inline-flex items-center gap-1 font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Open controls</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
