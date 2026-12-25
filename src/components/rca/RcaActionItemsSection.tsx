import React, { useState } from 'react';
import { CheckSquare, Plus, Trash2 } from 'lucide-react';
import type { RcaActionItem, RcaActionStatus } from '../../types/rca';
import { RCA_ACTION_STATUSES } from '../../utils/rca';
import { formatShortDate, generateId, isValidIsoDate } from '../../utils/compliance';
import { StatusText } from '../StatusText';
import { ConfirmModal } from '../ConfirmModal';

interface RcaActionItemsSectionProps {
  items: RcaActionItem[];
  defaultOwner: string;
  controlOptions: string[];
  onChange: (next: RcaActionItem[]) => void;
}

function getActionTone(status: RcaActionStatus): 'emerald' | 'cyan' | 'rose' | 'slate' {
  if (status === 'Verified') return 'emerald';
  if (status === 'In Progress') return 'cyan';
  if (status === 'Blocked') return 'rose';
  return 'slate';
}

export function RcaActionItemsSection({
  items,
  defaultOwner,
  controlOptions,
  onChange,
}: RcaActionItemsSectionProps) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState(defaultOwner);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [verificationCriteria, setVerificationCriteria] = useState('');
  const [linkedControlId, setLinkedControlId] = useState(controlOptions[0] || '');
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RcaActionItem | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 5) {
      setError('Action item title must be at least 5 characters.');
      return;
    }
    if (!owner.trim()) {
      setError('Owner is required.');
      return;
    }
    if (!isValidIsoDate(dueDate)) {
      setError('Due date must be a valid YYYY-MM-DD date.');
      return;
    }
    if (verificationCriteria.trim().length < 5) {
      setError('Verification criteria are required.');
      return;
    }
    const nextItem: RcaActionItem = {
      id: generateId('ACT'),
      title: title.trim().slice(0, 240),
      owner: owner.trim().slice(0, 120),
      dueDate,
      status: 'Open',
      verificationCriteria: verificationCriteria.trim().slice(0, 400),
      linkedControlId: linkedControlId || undefined,
    };
    onChange([...items, nextItem]);
    setTitle('');
    setVerificationCriteria('');
    setError(null);
    setAdding(false);
  };

  const verifiedCount = items.filter((a) => a.status === 'Verified').length;

  return (
    <section
      aria-labelledby="rca-actions-heading"
      className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CheckSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <h3 id="rca-actions-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
            Corrective Action Items
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {verifiedCount}/{items.length} verified
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131d31] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{adding ? 'Close' : 'Add action'}</span>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="rca-act-title" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Action Title
              </label>
              <input
                id="rca-act-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Enforce automated container base-image rebuild alerts"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
            <div>
              <label htmlFor="rca-act-owner" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Owner
              </label>
              <input
                id="rca-act-owner"
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rca-act-due" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Due Date
                </label>
                <input
                  id="rca-act-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label htmlFor="rca-act-ctrl" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Control
                </label>
                <select
                  id="rca-act-ctrl"
                  value={linkedControlId}
                  onChange={(e) => setLinkedControlId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  <option value="">None</option>
                  {controlOptions.map((cid) => (
                    <option key={cid} value={cid}>{cid}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="rca-act-verify" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Verification Criteria
              </label>
              <input
                id="rca-act-verify"
                type="text"
                value={verificationCriteria}
                onChange={(e) => setVerificationCriteria(e.target.value)}
                placeholder="How completion will be independently verified..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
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
              Save action
            </button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
          No corrective action items assigned yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1a2538] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3">Action & Verification Criteria</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Owner</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Due</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                <th className="py-2.5 pl-3 text-right whitespace-nowrap">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#182235] text-sm">
              {items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="py-3 pr-3 space-y-1 max-w-[380px]">
                    <p className="font-medium text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Verify: {item.verificationCriteria}
                    </p>
                    {item.linkedControlId && (
                      <span className="inline-block font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
                        Control: {item.linkedControlId}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {item.owner}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    {formatShortDate(item.dueDate)}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <select
                        aria-label={`Change status for action ${item.id}`}
                        value={item.status}
                        onChange={(e) =>
                          onChange(
                            items.map((a) =>
                              a.id === item.id
                                ? { ...a, status: e.target.value as RcaActionStatus }
                                : a
                            )
                          )
                        }
                        className="text-xs rounded-md border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] px-2 py-1 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      >
                        {RCA_ACTION_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <StatusText label={item.status} tone={getActionTone(item.status)} className="text-[11px]" />
                    </div>
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete action item ${item.id}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete action item?"
        description={`Remove "${deleteTarget?.title || ''}" from this RCA report?`}
        confirmLabel="Delete action"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onChange(items.filter((a) => a.id !== deleteTarget.id));
            setDeleteTarget(null);
          }
        }}
      />
    </section>
  );
}
