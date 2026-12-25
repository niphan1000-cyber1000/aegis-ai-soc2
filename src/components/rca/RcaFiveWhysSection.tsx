import React from 'react';
import { GitBranch, Layers } from 'lucide-react';
import type { RcaContributingFactor, RcaFiveWhysStep } from '../../types/rca';
import { StatusText } from '../StatusText';

interface RcaFiveWhysSectionProps {
  fiveWhys: RcaFiveWhysStep[];
  contributingFactors: RcaContributingFactor[];
}

function getImpactTone(impact: RcaContributingFactor['impact']): 'rose' | 'amber' | 'slate' {
  if (impact === 'Primary') return 'rose';
  if (impact === 'Secondary') return 'amber';
  return 'slate';
}

export function RcaFiveWhysSection({ fiveWhys, contributingFactors }: RcaFiveWhysSectionProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* 5 Whys Causal Chain */}
      <section
        aria-labelledby="rca-five-whys-heading"
        className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <h3 id="rca-five-whys-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
            5 Whys Causal Chain
          </h3>
        </div>

        <ol className="space-y-3">
          {fiveWhys.map((step) => (
            <li
              key={step.step}
              className="rounded-lg border border-slate-200/80 dark:border-[#1a2538] bg-slate-50/70 dark:bg-[#0b111e] p-3.5 space-y-1.5"
            >
              <div className="flex items-start gap-2.5">
                <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400 shrink-0 mt-0.5">
                  W{step.step}
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {step.question}
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {step.answer}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Basis: {step.evidenceBasis}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Contributing Factors */}
      <section
        aria-labelledby="rca-factors-heading"
        className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <h3 id="rca-factors-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
            Contributing Factors
          </h3>
        </div>

        {contributingFactors.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No contributing factors listed.</p>
        ) : (
          <ul className="space-y-3">
            {contributingFactors.map((cf) => (
              <li
                key={cf.id}
                className="rounded-lg border border-slate-200/80 dark:border-[#1a2538] bg-slate-50/70 dark:bg-[#0b111e] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {cf.category}
                  </span>
                  <StatusText label={cf.impact} tone={getImpactTone(cf.impact)} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {cf.factor}
                </p>
                {cf.linkedControlId && (
                  <p className="font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
                    Control: {cf.linkedControlId}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
