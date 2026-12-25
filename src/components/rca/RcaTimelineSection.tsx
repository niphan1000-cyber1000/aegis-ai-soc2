import React, { useState } from 'react';
import { Clock, Plus, Trash2 } from 'lucide-react';
import type { RcaTimelineEvent } from '../../types/rca';
import { RCA_TIMELINE_PHASES } from '../../utils/rca';
import { generateId } from '../../utils/compliance';
import { StatusText } from '../StatusText';

interface RcaTimelineSectionProps {
  events: RcaTimelineEvent[];
  onChange: (next: RcaTimelineEvent[]) => void;
}

function getPhaseTone(phase: RcaTimelineEvent['phase']): 'emerald' | 'cyan' | 'amber' | 'rose' | 'slate' {
  if (phase === 'Detection') return 'rose';
  if (phase === 'Triage') return 'amber';
  if (phase === 'Containment' || phase === 'Eradication') return 'cyan';
  if (phase === 'Recovery') return 'emerald';
  return 'slate';
}

export function RcaTimelineSection({ events, onChange }: RcaTimelineSectionProps) {
  const [adding, setAdding] = useState(false);
  const [timestamp, setTimestamp] = useState('');
  const [phase, setPhase] = useState<RcaTimelineEvent['phase']>('Follow-up');
  const [eventText, setEventText] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!timestamp.trim() || eventText.trim().length < 5) {
      setError('Enter a timestamp and an event description (at least 5 characters).');
      return;
    }
    const next: RcaTimelineEvent = {
      id: generateId('EVT'),
      timestamp: timestamp.trim().slice(0, 80),
      phase,
      event: eventText.trim().slice(0, 500),
      evidenceRef: evidenceRef.trim() ? evidenceRef.trim().slice(0, 120) : undefined,
    };
    onChange([...events, next]);
    setTimestamp('');
    setEventText('');
    setEvidenceRef('');
    setError(null);
    setAdding(false);
  };

  return (
    <section
      aria-labelledby="rca-timeline-heading"
      className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <h3 id="rca-timeline-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
            Evidence Timeline
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            ({events.length})
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131d31] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{adding ? 'Close' : 'Add event'}</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] p-4 space-y-3"
        >
          {error && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="rca-evt-ts" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Timestamp (UTC)
              </label>
              <input
                id="rca-evt-ts"
                type="text"
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                placeholder="2026-12-20 11:30 UTC"
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
            <div>
              <label htmlFor="rca-evt-phase" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Phase
              </label>
              <select
                id="rca-evt-phase"
                value={phase}
                onChange={(e) => setPhase(e.target.value as RcaTimelineEvent['phase'])}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                {RCA_TIMELINE_PHASES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rca-evt-ref" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Evidence Ref (Optional)
              </label>
              <input
                id="rca-evt-ref"
                type="text"
                value={evidenceRef}
                onChange={(e) => setEvidenceRef(e.target.value)}
                placeholder="e.g. EV-205"
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
          </div>
          <div>
            <label htmlFor="rca-evt-desc" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Event Description (avoid secrets or PII)
            </label>
            <input
              id="rca-evt-desc"
              type="text"
              value={eventText}
              onChange={(e) => setEventText(e.target.value)}
              placeholder="Describe the milestone or containment step..."
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white"
            >
              Save event
            </button>
          </div>
        </form>
      )}

      {events.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
          No timeline events recorded yet.
        </p>
      ) : (
        <ol className="relative border-l border-slate-200 dark:border-[#24324a] ml-2 space-y-4">
          {events.map((ev) => (
            <li key={ev.id} className="pl-5 relative group">
              <span
                className="w-2.5 h-2.5 rounded-full bg-cyan-500 border-2 border-white dark:border-[#0f1624] absolute -left-[5.5px] top-1"
                aria-hidden="true"
              />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {ev.timestamp}
                    </span>
                    <StatusText label={ev.phase} tone={getPhaseTone(ev.phase)} />
                    {ev.evidenceRef && (
                      <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
                        Ref: {ev.evidenceRef}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {ev.event}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChange(events.filter((item) => item.id !== ev.id))}
                  aria-label={`Remove timeline event ${ev.id}`}
                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 opacity-70 hover:opacity-100 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
