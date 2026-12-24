import React, { useEffect, useState } from 'react';
import { Download, RotateCcw, Upload, Sun, Moon } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import type { TrustCategory } from '../types/compliance';
import { TRUST_CATEGORIES, isValidIsoDate } from '../utils/compliance';
import { StatusText } from '../components/StatusText';
import { ConfirmModal } from '../components/ConfirmModal';
import { setSessionAuthToken } from '../services/aiService';

export function SettingsPage() {
  const {
    state,
    aiStatus,
    aiStatusLoading,
    setTheme,
    updateProfile,
    importDemoState,
    resetDemoData,
    notify,
  } = useCompliance();

  const [name, setName] = useState(state.profile.name);
  const [industry, setIndustry] = useState(state.profile.industry);
  const [cloudEnvironment, setCloudEnvironment] = useState(state.profile.cloudEnvironment);
  const [framework, setFramework] = useState(state.profile.framework);
  const [securityLead, setSecurityLead] = useState(state.profile.securityLead);
  const [auditTargetDate, setAuditTargetDate] = useState(state.profile.auditTargetDate);
  const [observationWindowMonths, setObservationWindowMonths] = useState(
    state.profile.observationWindowMonths
  );
  const [applicableCategories, setApplicableCategories] = useState<TrustCategory[]>(
    state.profile.applicableCategories
  );
  const [tokenInput, setTokenInput] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Sync local form fields when workspace state is imported or reset
  useEffect(() => {
    setName(state.profile.name);
    setIndustry(state.profile.industry);
    setCloudEnvironment(state.profile.cloudEnvironment);
    setFramework(state.profile.framework);
    setSecurityLead(state.profile.securityLead);
    setAuditTargetDate(state.profile.auditTargetDate);
    setObservationWindowMonths(state.profile.observationWindowMonths);
    setApplicableCategories(state.profile.applicableCategories);
  }, [state.profile]);

  const toggleCategory = (cat: TrustCategory) => {
    if (cat === 'Security') return;
    setApplicableCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      notify('Organization name must be at least 2 characters.', 'error');
      return;
    }
    if (!isValidIsoDate(auditTargetDate)) {
      notify('Audit target date must be a valid YYYY-MM-DD date.', 'error');
      return;
    }
    updateProfile({
      name: name.trim(),
      industry: industry.trim(),
      cloudEnvironment: cloudEnvironment.trim(),
      framework,
      securityLead: securityLead.trim() || 'Security Lead',
      auditTargetDate,
      observationWindowMonths: Math.max(1, Math.min(24, Number(observationWindowMonths) || 6)),
      applicableCategories,
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aegis-ai-soc2-demo-backup.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('Exported workspace JSON backup.', 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.json')) {
      setImportError('Only .json demo backup files are accepted.');
      e.target.value = '';
      return;
    }
    if (file.size > 500_000) {
      setImportError('Backup file must be smaller than 500 KB.');
      e.target.value = '';
      return;
    }
    const text = await file.text();
    setPendingImportJson(text);
    setImportError(null);
    e.target.value = '';
  };

  const confirmImport = () => {
    if (!pendingImportJson) return;
    const res = importDemoState(pendingImportJson);
    if (!res.ok) {
      setImportError(res.message);
    } else {
      setImportError(null);
    }
    setPendingImportJson(null);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure organization profile, audit scoping, theme appearance, and local demonstration data.
        </p>
      </div>

      {/* Organization Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 space-y-5"
      >
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Organization Profile & Scope</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="org-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Organization Name
            </label>
            <input
              id="org-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="org-industry" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Industry
            </label>
            <input
              id="org-industry"
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="org-cloud" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Cloud Environment
            </label>
            <input
              id="org-cloud"
              type="text"
              value={cloudEnvironment}
              onChange={(e) => setCloudEnvironment(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="org-lead" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Security Lead
            </label>
            <input
              id="org-lead"
              type="text"
              value={securityLead}
              onChange={(e) => setSecurityLead(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="org-fw" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Target Framework
            </label>
            <select
              id="org-fw"
              value={framework}
              onChange={(e) => setFramework(e.target.value as 'SOC 2 Type I' | 'SOC 2 Type II')}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
            >
              <option value="SOC 2 Type I">SOC 2 Type I</option>
              <option value="SOC 2 Type II">SOC 2 Type II</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="org-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Audit Target Date
              </label>
              <input
                id="org-date"
                type="date"
                value={auditTargetDate}
                onChange={(e) => setAuditTargetDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="org-window" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Window (mo)
              </label>
              <input
                id="org-window"
                type="number"
                min={1}
                max={24}
                value={observationWindowMonths}
                onChange={(e) => setObservationWindowMonths(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
            Applicable Trust Services Categories
          </span>
          <div className="flex flex-wrap gap-2">
            {TRUST_CATEGORIES.map((cat) => {
              const checked = applicableCategories.includes(cat);
              const disabled = cat === 'Security';
              return (
                <button
                  key={cat}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    checked
                      ? 'border-cyan-500/50 bg-cyan-50 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                      : 'border-slate-200 dark:border-[#24324a] text-slate-600 dark:text-slate-400'
                  } ${disabled ? 'opacity-80 cursor-not-allowed' : ''}`}
                >
                  {cat}{disabled ? ' (Required)' : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white"
          >
            Save profile
          </button>
        </div>
      </form>

      {/* AI Configuration Status (Read-Only — Never expose API key inputs) */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">AI Configuration Status</h3>
          <StatusText
            label={
              aiStatusLoading
                ? 'Checking backend...'
                : aiStatus.mode === 'live'
                ? 'Server-side Gemini Active'
                : 'Demo Simulation Active'
            }
            tone={aiStatusLoading ? 'slate' : aiStatus.mode === 'live' ? 'emerald' : 'amber'}
          />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {aiStatus.message}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-500">
          Model configuration: <span className="font-mono">{aiStatus.model}</span> · Auth required:{' '}
          <span className="font-mono">{aiStatus.authRequired ? 'Yes (Bearer)' : 'No (dev/demo)'}</span> · The Gemini API key stays on the server. An access token entered here is kept in memory only, until you reload the page.
        </p>
        {aiStatus.authRequired && (
          <form
            className="flex flex-col sm:flex-row sm:items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setSessionAuthToken(tokenInput);
              notify(
                tokenInput.trim()
                  ? 'Access token set for this session. It is checked on your next AI request.'
                  : 'Access token cleared.',
                'info'
              );
            }}
          >
            <label className="flex-1 text-xs font-medium text-slate-600 dark:text-slate-400">
              AI access token
              <input
                type="password"
                autoComplete="off"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0b111e] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-cyan-600 text-white"
            >
              Use token
            </button>
          </form>
        )}
      </section>

      {/* Appearance & Demo Data Controls */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Theme Settings</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors ${
                state.theme === 'dark'
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-200 dark:border-[#24324a] text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark Enterprise</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors ${
                state.theme === 'light'
                  ? 'border-cyan-600 bg-cyan-50 text-cyan-800'
                  : 'border-slate-200 dark:border-[#24324a] text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light Clean</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Demonstration Data</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
              <input type="file" accept=".json,application/json" onChange={(e) => void handleImportJson(e)} className="sr-only" />
            </label>
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset demo</span>
            </button>
          </div>
          {importError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {importError}
            </p>
          )}
        </div>
      </section>

      <ConfirmModal
        open={Boolean(pendingImportJson)}
        title="Import and replace workspace data?"
        description="The selected JSON file will be validated against the strict compliance schema (dates, scores, enums, duplicate IDs, and linked references) before replacing your current LocalStorage workspace."
        confirmLabel="Validate & import"
        onCancel={() => setPendingImportJson(null)}
        onConfirm={confirmImport}
      />

      <ConfirmModal
        open={resetOpen}
        title="Reset demonstration dataset?"
        description="This clears your local edits in LocalStorage and restores the initial Northstar Cloud Systems demo workspace."
        confirmLabel="Reset data"
        danger
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemoData();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
