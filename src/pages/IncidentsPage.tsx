import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Trash2, ArrowRight, X, ShieldAlert, AlertCircle } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import { useRca } from '../context/RcaContext';
import type { IncidentRecord, IncidentSeverity, IncidentStatus } from '../types/rca';
import type { TrustCategory } from '../types/compliance';
import { TRUST_CATEGORIES, formatShortDate, generateId, isValidIsoDate } from '../utils/compliance';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES, sanitizeIncidentForRca } from '../utils/rca';
import { StatusText } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';
import { RcaModeBadge } from '../components/rca/RcaModeBadge';

function getIncidentSeverityTone(sev: IncidentSeverity): 'rose' | 'amber' | 'cyan' | 'slate' {
  if (sev === 'SEV-1') return 'rose';
  if (sev === 'SEV-2') return 'amber';
  if (sev === 'SEV-3') return 'cyan';
  return 'slate';
}

function getIncidentStatusTone(status: IncidentStatus): 'emerald' | 'cyan' | 'amber' | 'rose' | 'slate' {
  if (status === 'Closed' || status === 'Resolved') return 'emerald';
  if (status === 'Contained') return 'cyan';
  if (status === 'Investigating') return 'amber';
  return 'rose';
}

export function IncidentsPage() {
  const { state, notify } = useCompliance();
  const { store, storageWarning, dismissStorageWarning, addIncident, deleteIncident } = useRca();

  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IncidentRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [incId, setIncId] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [severity, setSeverity] = useState<IncidentSeverity>('SEV-2');
  const [status, setStatus] = useState<IncidentStatus>('Investigating');
  const [category, setCategory] = useState<TrustCategory>('Security');
  const [detectedAt, setDetectedAt] = useState(new Date().toISOString().slice(0, 10));
  const [owner, setOwner] = useState(state.profile.securityLead);
  const [affectedService, setAffectedService] = useState('');
  const [selectedControls, setSelectedControls] = useState<string[]>(['CC7.3']);
  const [rawNotes, setRawNotes] = useState('');

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.incidents.filter((inc) => {
      const matchQuery =
        !q ||
        inc.id.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.affectedService.toLowerCase().includes(q) ||
        inc.owner.toLowerCase().includes(q) ||
        inc.linkedControlIds.some((cid) => cid.toLowerCase().includes(q));
      const matchSev = severityFilter === 'All' || inc.severity === severityFilter;
      const matchStatus = statusFilter === 'All' || inc.status === statusFilter;
      return matchQuery && matchSev && matchStatus;
    });
  }, [store.incidents, query, severityFilter, statusFilter]);

  const previewRedaction = useMemo(() => {
    if (!title && !summary && !rawNotes) return null;
    return sanitizeIncidentForRca({
      id: incId || 'INC-PREVIEW',
      title,
      summary,
      severity,
      status,
      category,
      detectedAt,
      owner,
      affectedService,
      linkedControlIds: selectedControls,
      rawNotes,
    }).redactionStats;
  }, [incId, title, summary, severity, status, category, detectedAt, owner, affectedService, selectedControls, rawNotes]);

  const openCreateModal = () => {
    setIncId(`INC-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 899))}`);
    setTitle('');
    setSummary('');
    setSeverity('SEV-2');
    setStatus('Investigating');
    setCategory('Security');
    setDetectedAt(new Date().toISOString().slice(0, 10));
    setOwner(state.profile.securityLead);
    setAffectedService('');
    setSelectedControls(state.controls.some((c) => c.id === 'CC7.3') ? ['CC7.3'] : state.controls[0]?.id ? [state.controls[0].id] : []);
    setRawNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const toggleControl = (controlId: string) => {
    setSelectedControls((prev) =>
      prev.includes(controlId) ? prev.filter((id) => id !== controlId) : [...prev, controlId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIsoDate(detectedAt)) {
      setFormError('Detected date must be a valid YYYY-MM-DD date.');
      return;
    }
    const candidate: IncidentRecord = {
      id: incId.trim() || generateId('INC'),
      title: title.trim(),
      summary: summary.trim(),
      severity,
      status,
      category,
      detectedAt,
      owner: owner.trim() || state.profile.securityLead,
      affectedService: affectedService.trim(),
      linkedControlIds: selectedControls,
      rawNotes: rawNotes.trim(),
    };
    const res = addIncident(candidate);
    if (!res.ok) {
      setFormError(res.message || 'Unable to log incident.');
      return;
    }
    notify(`Incident ${candidate.id.toUpperCase()} logged.`, 'success');
    setModalOpen(false);
    setFormError(null);
  };

  const rcaCount = Object.keys(store.reports).length;
  const openCount = store.incidents.filter((i) => i.status === 'Open' || i.status === 'Investigating').length;
  const sev12Count = store.incidents.filter((i) => i.severity === 'SEV-1' || i.severity === 'SEV-2').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Incidents & Root Cause Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track security incidents linked to SOC 2 controls and generate sanitized Root Cause Analysis reports.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Log incident</span>
        </button>
      </div>

      {storageWarning && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{storageWarning}</span>
          </div>
          <button
            type="button"
            onClick={dismissStorageWarning}
            aria-label="Dismiss storage warning"
            className="text-amber-700 dark:text-amber-300 hover:opacity-75"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Privacy Notice */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <ShieldAlert className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
        <span>
          Stored separately from your SOC 2 workspace in browser storage (<code className="font-mono text-cyan-700 dark:text-cyan-400">aegis_ai_rca_store_v1</code>). Before RCA generation or Demo Simulation, client-side sanitization strips tokens, API keys, private keys, emails, IPv4 addresses, and raw payloads.
        </span>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Incidents</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {store.incidents.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Open / Investigating</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {openCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">SEV-1 / SEV-2</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {sev12Count}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">RCA Reports Saved</span>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
            {rcaCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="incident-search" className="sr-only">Search incidents</label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="incident-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search incident ID, service, owner, or control..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="incident-sev-filter" className="sr-only">Filter by severity</label>
          <select
            id="incident-sev-filter"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="All">All severities</option>
            {INCIDENT_SEVERITIES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <label htmlFor="incident-status-filter" className="sr-only">Filter by status</label>
          <select
            id="incident-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="All">All statuses</option>
            {INCIDENT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Incidents List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">No incidents match your filters</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clear your search criteria or log a new security incident to generate an RCA report.
            </p>
          </div>
        ) : (
          filtered.map((inc) => {
            const existingReport = store.reports[inc.id];
            return (
              <article
                key={inc.id}
                className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-cyan-500/40 transition-colors"
              >
                <div className="min-w-0 space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                      {inc.id}
                    </span>
                    <StatusText label={inc.severity} tone={getIncidentSeverityTone(inc.severity)} />
                    <StatusText label={inc.status} tone={getIncidentStatusTone(inc.status)} />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {inc.category} · <span className="font-mono">{inc.affectedService}</span>
                    </span>
                    {existingReport && <RcaModeBadge source={existingReport.source} model={existingReport.model} />}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {inc.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                    {inc.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Owner: {inc.owner}</span>
                    <span className="font-mono">Detected: {formatShortDate(inc.detectedAt)}</span>
                    {inc.linkedControlIds.length > 0 && (
                      <span className="font-mono text-cyan-700 dark:text-cyan-400">
                        Controls: {inc.linkedControlIds.join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/incidents/${encodeURIComponent(inc.id)}/rca`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap"
                  >
                    <span>{existingReport ? 'Open RCA Report' : 'Generate RCA'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(inc)}
                    aria-label={`Delete incident ${inc.id}`}
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#24324a] text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Create Incident Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="incident-modal-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="incident-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                Log security incident
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close incident dialog"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="inc-id" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Incident ID
                </label>
                <input
                  id="inc-id"
                  type="text"
                  value={incId}
                  onChange={(e) => setIncId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label htmlFor="inc-sev" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Severity
                </label>
                <select
                  id="inc-sev"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {INCIDENT_SEVERITIES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="inc-status" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  id="inc-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as IncidentStatus)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {INCIDENT_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="inc-title" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Incident Title
              </label>
              <input
                id="inc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Delayed IAM token revocation on staging gateway"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="inc-summary" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Summary (sanitized automatically before RCA)
              </label>
              <textarea
                id="inc-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe impact, detection method, and scope without credentials..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="inc-service" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Affected Service
                </label>
                <input
                  id="inc-service"
                  type="text"
                  value={affectedService}
                  onChange={(e) => setAffectedService(e.target.value)}
                  placeholder="e.g. prod-auth-service"
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label htmlFor="inc-cat" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Trust Services Category
                </label>
                <select
                  id="inc-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TrustCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {TRUST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="inc-owner" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Incident Owner
                </label>
                <input
                  id="inc-owner"
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label htmlFor="inc-detected" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Detected Date
                </label>
                <input
                  id="inc-detected"
                  type="date"
                  value={detectedAt}
                  onChange={(e) => setDetectedAt(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Linked SOC 2 Controls ({selectedControls.length} selected)
              </span>
              <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {state.controls.map((c) => {
                  const checked = selectedControls.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 px-2 py-1 rounded text-xs cursor-pointer ${
                        checked
                          ? 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleControl(c.id)}
                        className="accent-cyan-600"
                      />
                      <span className="font-mono shrink-0">{c.id}</span>
                      <span className="truncate">{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="inc-notes" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Investigation Notes (Optional — secrets/PII redacted on analysis)
              </label>
              <textarea
                id="inc-notes"
                rows={2}
                value={rawNotes}
                onChange={(e) => setRawNotes(e.target.value)}
                placeholder="Brief operational observations..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
              {previewRedaction && (previewRedaction.secretsRedacted > 0 || previewRedaction.piiRedacted > 0) && (
                <p className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                  Sanitizer preview: {previewRedaction.secretsRedacted} secret pattern(s) and {previewRedaction.piiRedacted} PII item(s) will be redacted before RCA analysis.
                </p>
              )}
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white"
              >
                Save incident
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete incident ${deleteTarget?.id}?`}
        description="This also deletes any saved Root Cause Analysis report linked to this incident."
        confirmLabel="Delete incident"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteIncident(deleteTarget.id);
            notify(`Incident ${deleteTarget.id} removed.`, 'info');
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
