import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, X, Trash2, Edit3, Eye } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import type {
  Control,
  ControlPriority,
  EvidenceStatus,
  ImplementationStatus,
  TrustCategory,
} from '../types/compliance';
import {
  EVIDENCE_STATUSES,
  TRUST_CATEGORIES,
  formatShortDate,
  getEffectiveEvidenceStatus,
  getEvidenceExpirationState,
  validateControlInput,
} from '../utils/compliance';
import { StatusText, getEvidenceTone, getImplTone, getSeverityTone } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';

const PRIORITIES: ControlPriority[] = ['Critical', 'High', 'Medium', 'Low'];
const IMPL_STATUSES: ImplementationStatus[] = ['Implemented', 'In Progress', 'Needs Review', 'Not Started'];
const EV_STATUSES: EvidenceStatus[] = EVIDENCE_STATUSES;

function emptyControlForm(defaultOwner: string): Control {
  return {
    id: '',
    name: '',
    category: 'Security',
    description: '',
    owner: defaultOwner,
    priority: 'High',
    implementationStatus: 'Not Started',
    evidenceStatus: 'Missing',
    lastReviewed: new Date().toISOString().slice(0, 10),
    criteriaRef: '',
  };
}

export function ControlLibraryPage() {
  const { state, effectiveControls, addControl, updateControl, deleteControl, openCopilot } = useCompliance();
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'All';

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [evidenceFilter, setEvidenceFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');

  const [drawerControlId, setDrawerControlId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Control>(() => emptyControlForm(state.profile.securityLead));
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Control | null>(null);

  const drawerControl = useMemo(
    () => (drawerControlId ? effectiveControls.find((c) => c.id === drawerControlId) || null : null),
    [drawerControlId, effectiveControls]
  );

  useEffect(() => {
    if (!drawerControlId && !formOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (formOpen) setFormOpen(false);
        else if (drawerControlId) setDrawerControlId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerControlId, formOpen]);

  const filteredControls = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveControls.filter((c) => {
      const matchQuery =
        !q ||
        c.id.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.owner.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q);
      const matchCat = categoryFilter === 'All' || c.category === categoryFilter;
      const matchStatus = statusFilter === 'All' || c.implementationStatus === statusFilter;
      const matchEv = evidenceFilter === 'All' || c.evidenceStatus === evidenceFilter;
      const matchPri = priorityFilter === 'All' || c.priority === priorityFilter;
      return matchQuery && matchCat && matchStatus && matchEv && matchPri;
    });
  }, [effectiveControls, query, categoryFilter, statusFilter, evidenceFilter, priorityFilter]);

  const linkedEvidence = useMemo(() => {
    if (!drawerControl) return [];
    return state.evidence.filter((e) => e.linkedControlIds.includes(drawerControl.id));
  }, [drawerControl, state.evidence]);

  const deleteRefCounts = useMemo(() => {
    if (!deleteTarget) return { evidence: 0, risks: 0, gaps: 0 };
    return {
      evidence: state.evidence.filter((e) => e.linkedControlIds.includes(deleteTarget.id)).length,
      risks: state.risks.filter((r) => r.linkedControlId === deleteTarget.id).length,
      gaps: state.gaps.filter((g) => g.linkedControlId === deleteTarget.id).length,
    };
  }, [deleteTarget, state.evidence, state.risks, state.gaps]);

  const openCreateModal = () => {
    setEditingId(null);
    setFormData(emptyControlForm(state.profile.securityLead));
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (control: Control) => {
    setEditingId(control.id);
    setFormData({ ...control });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateControlInput(formData);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    const cleanId = formData.id.trim().toUpperCase();
    const derivedEvidenceStatus = editingId
      ? getEffectiveEvidenceStatus(editingId, state.evidence)
      : 'Missing';

    const payload: Control = {
      ...formData,
      id: editingId ? editingId : cleanId,
      name: formData.name.trim(),
      owner: formData.owner.trim(),
      description: formData.description.trim(),
      criteriaRef: formData.criteriaRef.trim() || cleanId,
      evidenceStatus: derivedEvidenceStatus,
    };

    if (editingId) {
      updateControl(editingId, payload);
    } else {
      const res = addControl(payload);
      if (!res.ok) {
        setFormError(res.message || 'Unable to add control.');
        return;
      }
    }
    setFormOpen(false);
  };

  const clearFilters = () => {
    setQuery('');
    setCategoryFilter('All');
    setStatusFilter('All');
    setEvidenceFilter('All');
    setPriorityFilter('All');
  };

  const hasFilters =
    Boolean(query.trim()) ||
    categoryFilter !== 'All' ||
    statusFilter !== 'All' ||
    evidenceFilter !== 'All' ||
    priorityFilter !== 'All';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Control Library
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Search, filter, assign ownership, and track implementation and evidence status across all SOC 2 controls.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add control</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <label htmlFor="control-search" className="sr-only">Search controls</label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="control-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, name, or owner..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="control-category-filter" className="sr-only">Filter by category</label>
            <select
              id="control-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="All">All categories</option>
              {TRUST_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="control-status-filter" className="sr-only">Filter by status</label>
            <select
              id="control-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="All">All statuses</option>
              {IMPL_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="control-evidence-filter" className="sr-only">Filter by evidence</label>
            <select
              id="control-evidence-filter"
              value={evidenceFilter}
              onChange={(e) => setEvidenceFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="All">All evidence</option>
              {EV_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="control-priority-filter" className="sr-only">Filter by priority</label>
            <select
              id="control-priority-filter"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="All">All priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Showing {filteredControls.length} of {effectiveControls.length} controls
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Controls Data Table */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] overflow-hidden">
        {filteredControls.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">No controls match your criteria</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try adjusting your search query or add a new control to your inventory.
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200"
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-600 text-white"
              >
                Add control
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1a2538] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0b111e]">
                  <th className="py-3 px-4 whitespace-nowrap">Control ID</th>
                  <th className="py-3 px-4 min-w-[220px]">Control Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4 whitespace-nowrap">Owner</th>
                  <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                  <th className="py-3 px-4 whitespace-nowrap">Implementation</th>
                  <th className="py-3 px-4 whitespace-nowrap">Evidence</th>
                  <th className="py-3 px-4 whitespace-nowrap">Reviewed</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182235] text-sm">
                {filteredControls.map((control) => (
                  <tr
                    key={control.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-[#131d31]/60 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400 whitespace-nowrap">
                      {control.id}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setDrawerControlId(control.id)}
                        className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors"
                      >
                        {control.name}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {control.category}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {control.owner}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText label={control.priority} tone={getSeverityTone(control.priority)} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText
                        label={control.implementationStatus}
                        tone={getImplTone(control.implementationStatus)}
                      />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusText label={control.evidenceStatus} tone={getEvidenceTone(control.evidenceStatus)} />
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatShortDate(control.lastReviewed)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDrawerControlId(control.id)}
                          aria-label={`View control ${control.id}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(control)}
                          aria-label={`Edit control ${control.id}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(control)}
                          aria-label={`Delete control ${control.id}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Control Detail Slide-Over Drawer */}
      {drawerControl && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Control detail ${drawerControl.id}`}
        >
          <div className="w-full max-w-lg h-full overflow-y-auto border-l border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624] p-6 shadow-2xl flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
                    {drawerControl.id} · {drawerControl.category}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                    {drawerControl.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerControlId(null)}
                  aria-label="Close control details"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-100 dark:border-[#182235] text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Owner</span>
                  <span className="mt-1 block font-medium text-slate-900 dark:text-slate-100">{drawerControl.owner}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Priority</span>
                  <span className="mt-1 block"><StatusText label={drawerControl.priority} tone={getSeverityTone(drawerControl.priority)} /></span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Implementation</span>
                  <span className="mt-1 block"><StatusText label={drawerControl.implementationStatus} tone={getImplTone(drawerControl.implementationStatus)} /></span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Evidence Status</span>
                  <span className="mt-1 block"><StatusText label={drawerControl.evidenceStatus} tone={getEvidenceTone(drawerControl.evidenceStatus)} /></span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Control Description</h4>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {drawerControl.description}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Linked Evidence ({linkedEvidence.length})
                  </h4>
                  <Link
                    to="/evidence"
                    onClick={() => setDrawerControlId(null)}
                    className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                  >
                    Manage in Vault
                  </Link>
                </div>
                {linkedEvidence.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No evidence records linked to this control yet. Effective status is <strong>Missing</strong>.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-[#182235]">
                    {linkedEvidence.map((ev) => {
                      const expState = getEvidenceExpirationState(ev);
                      const displayLabel = expState === 'Expired' ? 'Expired' : ev.reviewStatus === 'Approved' && expState === 'Expiring Soon' ? 'Expiring Soon' : ev.reviewStatus;
                      return (
                        <li key={ev.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{ev.title}</p>
                            <p className="font-mono text-slate-500 dark:text-slate-400">{ev.id} · expires {formatShortDate(ev.expirationDate)}</p>
                          </div>
                          <StatusText label={displayLabel} tone={getEvidenceTone(displayLabel)} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 dark:border-[#182235] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  openCopilot(
                    `Explain SOC 2 control ${drawerControl.id} (${drawerControl.name}) and recommend practical evidence artifacts.`
                  );
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035]"
              >
                Ask Copilot
              </button>
              <button
                type="button"
                onClick={() => {
                  openEditModal(drawerControl);
                }}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white"
              >
                Edit control
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Control Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="control-form-title"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="control-form-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId ? `Edit control ${editingId}` : 'Add new SOC 2 control'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close control form"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 rounded-lg px-3 py-2">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ctrl-id" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Control ID
                </label>
                <input
                  id="ctrl-id"
                  type="text"
                  disabled={Boolean(editingId)}
                  value={formData.id}
                  onChange={(e) => setFormData((p) => ({ ...p, id: e.target.value }))}
                  placeholder="e.g. CC9.9"
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="ctrl-category" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Trust Category
                </label>
                <select
                  id="ctrl-category"
                  value={formData.category}
                  onChange={(e) => setFormData((p) => ({ ...p, category: e.target.value as TrustCategory }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {TRUST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="ctrl-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Control Name
              </label>
              <input
                id="ctrl-name"
                type="text"
                value={formData.name}
                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Automated Secret Rotation"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="ctrl-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                id="ctrl-desc"
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe control objective, frequency, and enforcement mechanism..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ctrl-owner" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Owner
                </label>
                <input
                  id="ctrl-owner"
                  type="text"
                  value={formData.owner}
                  onChange={(e) => setFormData((p) => ({ ...p, owner: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="ctrl-priority" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Priority
                </label>
                <select
                  id="ctrl-priority"
                  value={formData.priority}
                  onChange={(e) => setFormData((p) => ({ ...p, priority: e.target.value as ControlPriority }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="ctrl-impl" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Implementation
                </label>
                <select
                  id="ctrl-impl"
                  value={formData.implementationStatus}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, implementationStatus: e.target.value as ImplementationStatus }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {IMPL_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Evidence Status (Derived)
                </span>
                <div className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-100/80 dark:bg-[#080d16] text-slate-600 dark:text-slate-300 flex items-center justify-between">
                  <StatusText
                    label={editingId ? getEffectiveEvidenceStatus(editingId, state.evidence) : 'Missing'}
                    tone={getEvidenceTone(editingId ? getEffectiveEvidenceStatus(editingId, state.evidence) : 'Missing')}
                  />
                  <span className="text-[11px] text-slate-400">Auto</span>
                </div>
              </div>

              <div>
                <label htmlFor="ctrl-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Last Reviewed
                </label>
                <input
                  id="ctrl-date"
                  type="date"
                  value={formData.lastReviewed}
                  onChange={(e) => setFormData((p) => ({ ...p, lastReviewed: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white"
              >
                {editingId ? 'Save changes' : 'Create control'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete control ${deleteTarget?.id}?`}
        description={`This removes the control and recalculates your internal readiness estimate immediately.${
          deleteRefCounts.evidence + deleteRefCounts.risks + deleteRefCounts.gaps > 0
            ? ` Linked references will be cleared (${deleteRefCounts.evidence} evidence, ${deleteRefCounts.risks} risk, ${deleteRefCounts.gaps} gap record(s)).`
            : ''
        }`}
        confirmLabel="Delete control"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteControl(deleteTarget.id);
            if (drawerControlId === deleteTarget.id) setDrawerControlId(null);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
