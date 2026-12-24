import React from 'react';

interface StatusTextProps {
  label: string;
  tone: 'emerald' | 'cyan' | 'amber' | 'rose' | 'slate';
  className?: string;
}

const TONE_CLASSES: Record<StatusTextProps['tone'], string> = {
  emerald: 'text-emerald-600 dark:text-emerald-400',
  cyan: 'text-cyan-700 dark:text-cyan-300',
  amber: 'text-amber-700 dark:text-amber-400',
  rose: 'text-rose-700 dark:text-rose-400',
  slate: 'text-slate-600 dark:text-slate-400',
};

const MARKER_CLASSES: Record<StatusTextProps['tone'], string> = {
  emerald: 'bg-emerald-500',
  cyan: 'bg-cyan-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-400 dark:bg-slate-500',
};

/**
 * Unboxed semantic status label with a compact square marker (zero pill enclosures).
 * Always conveys state with explicit text for color-blind accessibility.
 */
export function StatusText({ label, tone, className = '' }: StatusTextProps) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}>
      <span className={`w-1.5 h-1.5 rounded-[1px] shrink-0 ${MARKER_CLASSES[tone]}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function getImplTone(status: string): StatusTextProps['tone'] {
  if (status === 'Implemented') return 'emerald';
  if (status === 'In Progress') return 'cyan';
  if (status === 'Needs Review') return 'amber';
  return 'rose';
}

export function getEvidenceTone(status: string): StatusTextProps['tone'] {
  if (status === 'Verified' || status === 'Approved' || status === 'Valid') return 'emerald';
  if (status === 'Pending Review') return 'cyan';
  if (status === 'Expiring Soon') return 'amber';
  return 'rose';
}

export function getSeverityTone(severity: string): StatusTextProps['tone'] {
  if (severity === 'Critical') return 'rose';
  if (severity === 'High') return 'amber';
  if (severity === 'Medium') return 'cyan';
  return 'slate';
}

export function getRiskStatusTone(status: string): StatusTextProps['tone'] {
  if (status === 'Closed') return 'emerald';
  if (status === 'Mitigating') return 'cyan';
  if (status === 'Accepted') return 'amber';
  return 'rose';
}

export function getTaskTone(status: string): StatusTextProps['tone'] {
  if (status === 'Completed') return 'emerald';
  if (status === 'In Progress') return 'cyan';
  if (status === 'Blocked') return 'rose';
  return 'slate';
}
