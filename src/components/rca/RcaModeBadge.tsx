import React from 'react';
import type { RcaSource } from '../../types/rca';
import { StatusText } from '../StatusText';

interface RcaModeBadgeProps {
  source: RcaSource;
  model?: string;
}

/**
 * Visibly distinguishes Live Gemini AI responses from Demo Simulation outputs
 * using the repository's zero-pill StatusText convention.
 */
export function RcaModeBadge({ source, model }: RcaModeBadgeProps) {
  const isLive = source === 'Live Gemini';
  const label = isLive
    ? `Gemini AI${model ? ` · ${model}` : ''}`
    : 'Demo Simulation';

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
        isLive
          ? 'border-emerald-500/30 bg-emerald-500/10'
          : 'border-amber-500/30 bg-amber-500/10'
      }`}
      aria-label={`Analysis source: ${label}`}
    >
      <StatusText label={label} tone={isLive ? 'emerald' : 'amber'} />
    </span>
  );
}
