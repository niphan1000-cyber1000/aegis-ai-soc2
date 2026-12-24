import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit3, X, FileText, AlertCircle } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import type { EvidenceItem, EvidenceReviewStatus } from '../types/compliance';
import {
  EVIDENCE_REVIEW_STATUSES,
  daysUntil,
  formatShortDate,
  generateId,
  getEvidenceExpirationState,
  isValidIsoDate,
} from '../utils/compliance';
import { StatusText, getEvidenceTone } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';

const REVIEW_STATUSES: EvidenceReviewStatus[] = EVIDENCE_REVIEW_STATUSES;
const ALLOWED_FILE_TYPES = ['PDF', 'CSV', 'XLSX', 'JSON', 'PNG'];

export function EvidenceVaultPage() {
  const { state, metrics, addEvidence, updateEvidence, deleteEvidence } = useCompliance();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EvidenceItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState(state.profile.securityLead);
  const [selectedControlIds, setSelectedControlIds] = useState<string[]>([]);
  const [collectionDate, setCollectionDate] = useState(new Date().toISOString().slice(0, 10));
  const [expirationDate, setExpirationDate] = useState('2027-06-30');
  const [reviewStatus, setReviewStatus] = useState<EvidenceReviewStatus>('Pending Review');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('PDF');
  const [fileSizeKb, setFileSizeKb] = useState(250);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!formOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFormOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.evidence.filter((ev) => {
      const expState = getEvidenceExpirationState(ev);
      const matchQuery =
        !q ||
        ev.id.toLowerCase().includes(q) ||
        ev.title.toLowerCase().includes(q) ||
        ev.fileName.toLowerCase().includes(q) ||
        ev.owner.toLowerCase().includes(q) ||
        ev.linkedControlIds.some((id) => id.toLowerCase().includes(q));
      const matchStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Alerts' ? expState !== 'Valid' : ev.reviewStatus === statusFilter);
      return matchQuery && matchStatus;
    });
  }, [state.evidence, query, statusFilter]);

  const openCreateModal = () => {
    setEditingId(null);
    setTitle('');
    setOwner(state.profile.securityLead);
    setSelectedControlIds(state.controls[0]?.id ? [state.controls[0].id] : []);
    setCollectionDate(new Date().toISOString().slice(0, 10));
    setExpirationDate('2027-06-30');
    setReviewStatus('Pending Review');
    setFileName('');
    setFileType('PDF');
    setFileSizeKb(250);
    setNotes('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (ev: EvidenceItem) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setOwner(ev.owner);
    setSelectedControlIds([...ev.linkedControlIds]);
    setCollectionDate(ev.collectionDate);
    setExpirationDate(ev.expirationDate);
    setReviewStatus(ev.reviewStatus);
    setFileName(ev.fileName);
    setFileType(ev.fileType);
    setFileSizeKb(ev.fileSizeKb);
    setNotes(ev.notes);
    setFormError(null);
    setFormOpen(true);
  };

  const toggleLinkedControl = (controlId: string) => {
    setSelectedControlIds((prev) =>
      prev.includes(controlId) ? prev.filter((id) => id !== controlId) : [...prev, controlId]
    );
  };

  const handleFileMetadataPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setFormError('Selected file metadata exceeds 25 MB validation limit.');
      return;
    }
    const ext = (file.name.split('.').pop() || 'PDF').toUpperCase();
    setFileName(file.name.slice(0, 120));
    setFileType(ALLOWED_FILE_TYPES.includes(ext) ? ext : 'PDF');
    setFileSizeKb(Math.max(1, Math.round(file.size / 1024)));
    setFormError(null);
    // Do NOT read or store actual file contents in the demo build
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setFormError('Evidence title must be at least 3 characters.');
      return;
    }
    if (!fileName.trim()) {
      setFormError('Demo file name is required.');
      return;
    }
    if (!isValidIsoDate(collectionDate) || !isValidIsoDate(expirationDate)) {
      setFormError('Collection and expiration dates must be valid YYYY-MM-DD dates.');
      return;
    }
    if (expirationDate < collectionDate) {
      setFormError('Expiration date must be on or after the collection date.');
      return;
    }

    const payload: EvidenceItem = {
      id: editingId || generateId('EV'),
      title: title.trim(),
      owner: owner.trim() || state.profile.securityLead,
      linkedControlIds: selectedControlIds,
      collectionDate,
      expirationDate,
      reviewStatus,
      fileName: fileName.trim(),
      fileType,
      fileSizeKb: Math.max(1, Math.min(50000, Number(fileSizeKb) || 120)),
      notes: notes.trim() || 'Demo metadata only — no confidential file content uploaded.',
    };

    const res = editingId ? updateEvidence(editingId, payload) : addEvidence(payload);
    if (!res.ok) {
      setFormError(res.message || 'Unable to save evidence record.');
      return;
    }

    setFormOpen(false);
    setFormError(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Evidence Vault
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track audit artifact metadata, linked controls, reviewer approvals, and automatic expiry exclusions.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Log evidence metadata</span>
        </button>
      </div>

      {/* Warning Notice */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Demo metadata vault only: selecting a file extracts only name, type, and size. Never store real confidential audit files or credentials in browser storage. Evidence metadata notes and file names are never sent to AI endpoints.
        </span>
      </div>

      {/* Compact Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Verified Evidence Coverage</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
            {metrics.evidenceCoveragePercent}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Artifacts</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {state.evidence.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Expiring Within 30d</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {metrics.expiringEvidenceCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Expired (Excluded)</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {metrics.expiredEvidenceCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="evidence-search" className="sr-only">Search evidence</label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="evidence-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search evidence title, control ID, or filename..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0f1624] border border-slate-200 dark:border-[#1a2538] overflow-x-auto">
          {['All', 'Alerts', ...REVIEW_STATUSES].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? 'bg-white dark:bg-[#1a2740] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Evidence Table */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">No evidence records found</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No evidence metadata records match this filter. Adjust search criteria or log a new artifact.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1a2538] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0b111e]">
                  <th className="py-3 px-3 whitespace-nowrap">Evidence</th>
                  <th className="py-3 px-3 whitespace-nowrap">Linked Controls</th>
                  <th className="py-3 px-3 whitespace-nowrap">Owner</th>
                  <th className="py-3 px-3 whitespace-nowrap">Collected</th>
                  <th className="py-3 px-3 whitespace-nowrap">Expiration</th>
                  <th className="py-3 px-3 whitespace-nowrap">Review Status</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#182235] text-sm">
                {filtered.map((ev) => {
                  const expState = getEvidenceExpirationState(ev);
                  const days = daysUntil(ev.expirationDate);
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/80 dark:hover:bg-[#131d31]/60 transition-colors">
                      <td className="py-3 px-3 max-w-[260px]">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{ev.title}</p>
                            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                              {ev.fileName} · {ev.fileType} · {ev.fileSizeKb} KB
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-cyan-700 dark:text-cyan-400 max-w-[140px] truncate">
                        {ev.linkedControlIds.join(', ') || 'Unlinked'}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {ev.owner}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(ev.collectionDate)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                            {formatShortDate(ev.expirationDate)}
                          </span>
                          {expState !== 'Valid' && (
                            <span
                              className={`text-[11px] font-medium ${
                                expState === 'Expired' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {expState === 'Expired'
                                ? ev.reviewStatus === 'Expired' && days >= 0
                                  ? 'Marked expired'
                                  : `${Math.abs(days)}d expired`
                                : `Expires in ${days}d`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <select
                            aria-label={`Change review status for ${ev.id}`}
                            value={ev.reviewStatus}
                            onChange={(e) =>
                              updateEvidence(ev.id, { reviewStatus: e.target.value as EvidenceReviewStatus })
                            }
                            className="text-xs rounded-md border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] px-2 py-1 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                          >
                            {REVIEW_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                          <StatusText
                            label={expState === 'Valid' ? 'Active' : expState}
                            tone={getEvidenceTone(expState)}
                            className="text-[11px]"
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(ev)}
                            aria-label={`Edit evidence ${ev.id}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ev)}
                            aria-label={`Delete evidence ${ev.id}`}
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

      {/* Add / Edit Evidence Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="evidence-modal-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="evidence-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId ? `Edit evidence ${editingId}` : 'Log evidence metadata'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close evidence dialog"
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

            <div>
              <label htmlFor="ev-title" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Evidence Title
              </label>
              <input
                id="ev-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Q1 2027 IAM Access Audit Export"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Linked Controls ({selectedControlIds.length} selected)
              </span>
              <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {state.controls.map((c) => {
                  const checked = selectedControlIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 px-2 py-1 rounded text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleLinkedControl(c.id)}
                        className="accent-cyan-600"
                      />
                      <span className="font-mono shrink-0">{c.id}</span>
                      <span className="truncate">{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ev-owner" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Owner
                </label>
                <input
                  id="ev-owner"
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label htmlFor="ev-status" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Review Status
                </label>
                <select
                  id="ev-status"
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as EvidenceReviewStatus)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {REVIEW_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ev-col" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Collection Date
                </label>
                <input
                  id="ev-col"
                  type="date"
                  value={collectionDate}
                  onChange={(e) => setCollectionDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label htmlFor="ev-exp" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Expiration Date
                </label>
                <input
                  id="ev-exp"
                  type="date"
                  value={expirationDate}
                  onChange={(e) => setExpirationDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="ev-file" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Demo File Name
                </label>
                <label className="text-xs font-medium text-cyan-600 dark:text-cyan-400 cursor-pointer hover:underline">
                  Read metadata from file
                  <input type="file" onChange={handleFileMetadataPick} className="sr-only" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  id="ev-file"
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="sample-export.pdf"
                  className="col-span-2 px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <select
                  aria-label="File type"
                  value={fileType}
                  onChange={(e) => setFileType(e.target.value)}
                  className="px-2 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {ALLOWED_FILE_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="ev-notes" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Review Notes (Optional — local only, never sent to AI)
              </label>
              <textarea
                id="ev-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Context on scope or sampling window..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white"
              >
                {editingId ? 'Save changes' : 'Save metadata'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete evidence ${deleteTarget?.id}?`}
        description="This removes the evidence metadata entry and immediately recalculates effective evidence status and readiness estimates for any linked controls."
        confirmLabel="Delete record"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteEvidence(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
