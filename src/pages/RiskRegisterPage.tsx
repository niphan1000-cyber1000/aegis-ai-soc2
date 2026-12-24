import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Edit3, X } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import type { RiskItem, RiskStatus, TrustCategory } from '../types/compliance';
import {
  TRUST_CATEGORIES,
  calculateRiskScore,
  formatShortDate,
  generateId,
  getRiskLevel,
  isValidIsoDate,
} from '../utils/compliance';
import { StatusText, getRiskStatusTone, getSeverityTone } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';

const RISK_STATUSES: RiskStatus[] = ['Open', 'Mitigating', 'Accepted', 'Closed'];

function heatmapCellColor(score: number, selected: boolean): string {
  const ring = selected ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-white dark:ring-offset-[#0f1624]' : '';
  if (score >= 16) return `bg-rose-600/25 dark:bg-rose-500/30 border-rose-500/50 text-rose-800 dark:text-rose-200 ${ring}`;
  if (score >= 10) return `bg-amber-500/25 dark:bg-amber-500/25 border-amber-500/45 text-amber-900 dark:text-amber-200 ${ring}`;
  if (score >= 5) return `bg-cyan-500/20 dark:bg-cyan-500/20 border-cyan-500/35 text-cyan-900 dark:text-cyan-200 ${ring}`;
  return `bg-emerald-500/15 dark:bg-emerald-500/15 border-emerald-500/30 text-emerald-900 dark:text-emerald-200 ${ring}`;
}

export function RiskRegisterPage() {
  const { state, addRisk, updateRisk, deleteRisk } = useCompliance();
  const [selectedCell, setSelectedCell] = useState<{ l: number; i: number } | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RiskItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState<Omit<RiskItem, 'id'>>({
    title: '',
    description: '',
    category: 'Security',
    likelihood: 3,
    impact: 4,
    owner: state.profile.securityLead,
    mitigationPlan: '',
    dueDate: '2027-02-15',
    status: 'Open',
    linkedControlId: '',
  });

  useEffect(() => {
    if (!formOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFormOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen]);

  const cellCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of state.risks) {
      if (r.status === 'Closed') continue;
      const key = `${r.likelihood}-${r.impact}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [state.risks]);

  const filtered = useMemo(() => {
    return [...state.risks]
      .filter((r) => {
        const matchCell = !selectedCell || (r.likelihood === selectedCell.l && r.impact === selectedCell.i);
        const matchStatus = statusFilter === 'All' || r.status === statusFilter;
        return matchCell && matchStatus;
      })
      .sort(
        (a, b) =>
          calculateRiskScore(b.likelihood, b.impact) - calculateRiskScore(a.likelihood, a.impact)
      );
  }, [state.risks, selectedCell, statusFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      title: '',
      description: '',
      category: 'Security',
      likelihood: 3,
      impact: 4,
      owner: state.profile.securityLead,
      mitigationPlan: '',
      dueDate: '2027-02-15',
      status: 'Open',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (item: RiskItem) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description,
      category: item.category,
      likelihood: item.likelihood,
      impact: item.impact,
      owner: item.owner,
      mitigationPlan: item.mitigationPlan,
      dueDate: item.dueDate,
      status: item.status,
      linkedControlId: item.linkedControlId,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) {
      setFormError('Risk title must be at least 3 characters.');
      return;
    }
    if (form.mitigationPlan.trim().length < 5) {
      setFormError('Provide a brief mitigation plan.');
      return;
    }
    if (!isValidIsoDate(form.dueDate)) {
      setFormError('Due date must be a valid YYYY-MM-DD date.');
      return;
    }

    const cleanLinked = form.linkedControlId?.trim() || undefined;
    if (editingId) {
      updateRisk(editingId, {
        ...form,
        title: form.title.trim(),
        mitigationPlan: form.mitigationPlan.trim(),
        linkedControlId: cleanLinked,
      });
    } else {
      addRisk({
        id: generateId('RSK'),
        ...form,
        title: form.title.trim(),
        description: form.description.trim() || form.title.trim(),
        mitigationPlan: form.mitigationPlan.trim(),
        linkedControlId: cleanLinked,
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Risk Register
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Score risks by Likelihood × Impact (1–25), filter via the interactive heatmap, and track mitigation plans.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add risk</span>
        </button>
      </div>

      {/* Interactive 5x5 Heatmap + Legend */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Interactive Risk Heatmap</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any cell to filter the register by exact Likelihood and Impact score.
              </p>
            </div>
            {selectedCell && (
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
              >
                Clear cell filter (L{selectedCell.l} × I{selectedCell.i})
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[380px]">
              <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] gap-1.5 items-center">
                <div className="text-[11px] font-medium text-slate-400 text-right pr-2">L \ I</div>
                {[1, 2, 3, 4, 5].map((impact) => (
                  <div key={impact} className="text-center text-xs font-mono text-slate-500 dark:text-slate-400">
                    I{impact}
                  </div>
                ))}

                {[5, 4, 3, 2, 1].map((likelihood) => (
                  <React.Fragment key={likelihood}>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 text-right pr-2">
                      L{likelihood}
                    </div>
                    {[1, 2, 3, 4, 5].map((impact) => {
                      const score = calculateRiskScore(likelihood, impact);
                      const count = cellCounts.get(`${likelihood}-${impact}`) || 0;
                      const isSelected = selectedCell?.l === likelihood && selectedCell?.i === impact;
                      return (
                        <button
                          key={`${likelihood}-${impact}`}
                          type="button"
                          onClick={() =>
                            setSelectedCell(isSelected ? null : { l: likelihood, i: impact })
                          }
                          aria-label={`Likelihood ${likelihood} Impact ${impact}, score ${score}, ${count} active risks`}
                          className={`h-12 rounded-lg border text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${heatmapCellColor(
                            score,
                            isSelected
                          )}`}
                        >
                          <span className="text-[10px] opacity-75">{score}</span>
                          <span className="text-sm font-semibold">{count > 0 ? count : '—'}</span>
                        </button>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tier Summary Panel */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">Risk Tier Breakdown</h3>
            <div className="space-y-3">
              {(['Critical', 'High', 'Medium', 'Low'] as const).map((level) => {
                const count = state.risks.filter(
                  (r) =>
                    r.status !== 'Closed' &&
                    getRiskLevel(calculateRiskScore(r.likelihood, r.impact)) === level
                ).length;
                const totalOpen = Math.max(
                  1,
                  state.risks.filter((r) => r.status !== 'Closed').length
                );
                const pct = Math.round((count / totalOpen) * 100);
                const barClass =
                  level === 'Critical'
                    ? 'bg-rose-500'
                    : level === 'High'
                    ? 'bg-amber-500'
                    : level === 'Medium'
                    ? 'bg-cyan-500'
                    : 'bg-emerald-500';
                const rangeText =
                  level === 'Critical'
                    ? 'Score 16–25'
                    : level === 'High'
                    ? 'Score 10–15'
                    : level === 'Medium'
                    ? 'Score 5–9'
                    : 'Score 1–4';
                return (
                  <div key={level}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {level} <span className="text-slate-400 font-normal">· {rangeText}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1a2538] overflow-hidden">
                      <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-[#182235] space-y-2">
            <span className="block text-xs text-slate-500 dark:text-slate-400">Filter status</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {['All', ...RISK_STATUSES].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === s
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-100 dark:bg-[#131d31] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Risk Table */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No risk items match the current heatmap cell or status filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1a2538] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0b111e]">
                  <th className="py-3 px-4 whitespace-nowrap">Risk ID</th>
                  <th className="py-3 px-4 min-w-[220px]">Risk & Mitigation</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">L × I</th>
                  <th className="py-3 px-4 whitespace-nowrap">Score / Tier</th>
                  <th className="py-3 px-4 whitespace-nowrap">Owner</th>
                  <th className="py-3 px-4 whitespace-nowrap">Due Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182235] text-sm">
                {filtered.map((risk) => {
                  const score = calculateRiskScore(risk.likelihood, risk.impact);
                  const level = getRiskLevel(score);
                  return (
                    <tr key={risk.id} className="hover:bg-slate-50/80 dark:hover:bg-[#131d31]/60 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400 whitespace-nowrap">
                        {risk.id}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{risk.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                          {risk.mitigationPlan}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {risk.likelihood} × {risk.impact}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-white w-5">
                            {score}
                          </span>
                          <StatusText label={level} tone={getSeverityTone(level)} />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {risk.owner}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(risk.dueDate)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusText label={risk.status} tone={getRiskStatusTone(risk.status)} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(risk)}
                            aria-label={`Edit risk ${risk.id}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(risk)}
                            aria-label={`Delete risk ${risk.id}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Risk Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="risk-modal-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="risk-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId ? `Edit risk ${editingId}` : 'Register new risk'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} aria-label="Close risk modal" className="p-1 text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 rounded-lg px-3 py-2">
                {formError}
              </p>
            )}

            <div>
              <label htmlFor="risk-title" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Risk Title
              </label>
              <input
                id="risk-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Missing MFA on Legacy Staging Account"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="risk-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Risk Description
              </label>
              <textarea
                id="risk-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="risk-cat" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  id="risk-cat"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as TrustCategory }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                >
                  {TRUST_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="risk-l" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Likelihood (1–5)
                </label>
                <select
                  id="risk-l"
                  value={form.likelihood}
                  onChange={(e) => setForm((p) => ({ ...p, likelihood: Number(e.target.value) as 1|2|3|4|5 }))}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                >
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="risk-i" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Impact (1–5)
                </label>
                <select
                  id="risk-i"
                  value={form.impact}
                  onChange={(e) => setForm((p) => ({ ...p, impact: Number(e.target.value) as 1|2|3|4|5 }))}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                >
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              Calculated risk score:{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {calculateRiskScore(form.likelihood, form.impact)}/25 ({getRiskLevel(calculateRiskScore(form.likelihood, form.impact))})
              </span>
            </div>

            <div>
              <label htmlFor="risk-plan" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Mitigation Plan
              </label>
              <textarea
                id="risk-plan"
                rows={2}
                value={form.mitigationPlan}
                onChange={(e) => setForm((p) => ({ ...p, mitigationPlan: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="risk-owner" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Owner
                </label>
                <input
                  id="risk-owner"
                  type="text"
                  value={form.owner}
                  onChange={(e) => setForm((p) => ({ ...p, owner: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="risk-due" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Due Date
                </label>
                <input
                  id="risk-due"
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="risk-status" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  id="risk-status"
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as RiskStatus }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                >
                  {RISK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="risk-control" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Linked Control (Optional)
              </label>
              <select
                id="risk-control"
                value={form.linkedControlId || ''}
                onChange={(e) => setForm((p) => ({ ...p, linkedControlId: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
              >
                <option value="">None</option>
                {state.controls.map((c) => (
                  <option key={c.id} value={c.id}>{c.id} — {c.name}</option>
                ))}
              </select>
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white">
                {editingId ? 'Save risk' : 'Add risk'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete risk ${deleteTarget?.id}?`}
        description="This permanently removes this risk from the demo register and updates heatmap counts."
        confirmLabel="Delete risk"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteRisk(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
