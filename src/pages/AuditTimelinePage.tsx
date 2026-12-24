import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Edit3, X, AlertCircle } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import type { AuditTask, TaskStatus } from '../types/compliance';
import { daysUntil, formatShortDate, generateId, isTaskOverdue, isValidIsoDate } from '../utils/compliance';
import { StatusText, getTaskTone } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';

const PHASES: AuditTask['phase'][] = [
  'Scoping & Baseline',
  'Control Remediation',
  'Evidence Collection',
  'Readiness Review',
  'Fieldwork',
];

const TASK_STATUSES: TaskStatus[] = ['Not Started', 'In Progress', 'Completed', 'Blocked'];

export function AuditTimelinePage() {
  const { state, metrics, addTask, updateTask, deleteTask } = useCompliance();
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AuditTask | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState<Omit<AuditTask, 'id'>>({
    title: '',
    phase: 'Control Remediation',
    owner: state.profile.securityLead,
    dueDate: '2027-02-01',
    status: 'Not Started',
    description: '',
  });

  useEffect(() => {
    if (!formOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFormOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen]);

  const phaseSummary = useMemo(() => {
    return PHASES.map((phase) => {
      const items = state.tasks.filter((t) => t.phase === phase);
      const completed = items.filter((t) => t.status === 'Completed').length;
      const pct = items.length === 0 ? 0 : Math.round((completed / items.length) * 100);
      return { phase, total: items.length, completed, pct };
    });
  }, [state.tasks]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      title: '',
      phase: 'Control Remediation',
      owner: state.profile.securityLead,
      dueDate: '2027-02-01',
      status: 'Not Started',
      description: '',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (task: AuditTask) => {
    setEditingId(task.id);
    setForm({
      title: task.title,
      phase: task.phase,
      owner: task.owner,
      dueDate: task.dueDate,
      status: task.status,
      description: task.description,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) {
      setFormError('Milestone title must be at least 3 characters.');
      return;
    }
    if (!form.owner.trim()) {
      setFormError('Task owner is required.');
      return;
    }
    if (!isValidIsoDate(form.dueDate)) {
      setFormError('Due date must be a valid YYYY-MM-DD date.');
      return;
    }

    if (editingId) {
      updateTask(editingId, { ...form, title: form.title.trim(), owner: form.owner.trim() });
    } else {
      addTask({
        id: generateId('TSK'),
        ...form,
        title: form.title.trim(),
        owner: form.owner.trim(),
        description: form.description.trim(),
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Audit Timeline
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track preparation milestones ahead of target audit date{' '}
            <span className="font-mono text-slate-900 dark:text-slate-200">{formatShortDate(state.profile.auditTargetDate)}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add milestone</span>
        </button>
      </div>

      {/* Phase Visualization Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Preparation Phases</h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {state.tasks.filter((t) => t.status === 'Completed').length}/{state.tasks.length} completed · {metrics.overdueTasks} overdue
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {phaseSummary.map((p, idx) => (
            <div key={p.phase} className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-slate-400">0{idx + 1}</span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {p.completed}/{p.total}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {p.phase}
              </p>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#1a2538] overflow-hidden">
                <div className="h-full bg-cyan-500 transition-all duration-300" style={{ width: `${p.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Chronological Timeline List */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6">
        {state.tasks.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
            No milestones scheduled yet. Add your first preparation task.
          </p>
        ) : (
          <ol className="relative border-l border-slate-200 dark:border-[#24324a] ml-2.5 space-y-6">
            {state.tasks.map((task) => {
              const overdue = isTaskOverdue(task);
              const d = daysUntil(task.dueDate);
              const dotClass =
                task.status === 'Completed'
                  ? 'bg-emerald-500'
                  : overdue
                  ? 'bg-rose-500'
                  : task.status === 'In Progress'
                  ? 'bg-cyan-500'
                  : 'bg-slate-400 dark:bg-slate-600';

              return (
                <li key={task.id} className="pl-6 relative">
                  <span
                    className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-white dark:ring-[#0f1624] ${dotClass}`}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{formatShortDate(task.dueDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.phase}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.owner}</span>
                        {overdue && (
                          <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                            <AlertCircle className="w-3 h-3" />
                            Overdue by {Math.abs(d)}d
                          </span>
                        )}
                      </div>
                      <h4 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                        {task.title}
                      </h4>
                      {task.description && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {task.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Change status for ${task.title}`}
                        value={task.status}
                        onChange={(e) =>
                          updateTask(task.id, { status: e.target.value as TaskStatus })
                        }
                        className="text-xs rounded-md border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] px-2 py-1 text-slate-800 dark:text-slate-200"
                      >
                        {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <StatusText label={task.status} tone={getTaskTone(task.status)} className="hidden md:inline-flex" />
                      <button
                        type="button"
                        onClick={() => openEdit(task)}
                        aria-label={`Edit task ${task.title}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-cyan-500"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(task)}
                        aria-label={`Delete task ${task.title}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0f1624] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="task-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {editingId ? 'Edit audit milestone' : 'Add audit milestone'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} aria-label="Close milestone modal" className="p-1 text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{formError}</p>
            )}
            <div>
              <label htmlFor="tsk-title" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Title
              </label>
              <input
                id="tsk-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tsk-phase" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Phase
                </label>
                <select
                  id="tsk-phase"
                  value={form.phase}
                  onChange={(e) => setForm((p) => ({ ...p, phase: e.target.value as AuditTask['phase'] }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                >
                  {PHASES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="tsk-due" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Due Date
                </label>
                <input
                  id="tsk-due"
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tsk-owner" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Owner
                </label>
                <input
                  id="tsk-owner"
                  type="text"
                  value={form.owner}
                  onChange={(e) => setForm((p) => ({ ...p, owner: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="tsk-status" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  id="tsk-status"
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as TaskStatus }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                >
                  {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="tsk-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                id="tsk-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white">
                {editingId ? 'Save milestone' : 'Add milestone'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete audit milestone?"
        description={`Remove "${deleteTarget?.title}" from the audit timeline?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteTask(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
