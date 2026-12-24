import React, { useState } from 'react';
import { Copy, Download, Loader2, Printer, Sparkles, Check } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import type { PolicyDraft, PolicyKey } from '../types/compliance';
import { POLICY_META } from '../data/seedData';
import { generatePolicyDraft } from '../services/aiService';
import { SafeMarkdown } from '../components/SafeMarkdown';

const POLICY_KEYS = Object.keys(POLICY_META) as PolicyKey[];

export function PolicyGeneratorPage() {
  const { state, aiStatus, updatePolicy, notify } = useCompliance();
  const [selectedKey, setSelectedKey] = useState<PolicyKey>('information-security');
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [extraContext, setExtraContext] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const policy = state.policies[selectedKey];

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const result = await generatePolicyDraft(selectedKey, state, extraContext);
      updatePolicy(selectedKey, {
        content: result.content,
        source: result.source,
        status: 'Draft',
      });
      notify(`Updated "${policy.title}" draft (${result.source}).`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Policy draft generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(policy.content);
      setCopied(true);
      notify('Policy draft copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('Clipboard unavailable in this browser context.', 'error');
    }
  };

  const handleDownloadMd = () => {
    const blob = new Blob([policy.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedKey}-draft.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('Downloaded Markdown policy draft.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Policy Generator
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Draft, customize, review, copy, and export editable SOC 2 security policy templates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .md</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-cyan-600 text-white hover:bg-slate-800 dark:hover:bg-cyan-500 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Template Selector Column */}
        <div className="no-print lg:col-span-4 space-y-2">
          {POLICY_KEYS.map((key) => {
            const meta = POLICY_META[key];
            const item = state.policies[key];
            const active = selectedKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedKey(key);
                  setError(null);
                }}
                className={`w-full text-left rounded-xl border p-4 transition-colors ${
                  active
                    ? 'border-cyan-500/50 bg-cyan-50/70 dark:bg-cyan-500/10'
                    : 'border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] hover:border-slate-300 dark:hover:border-[#2a3b58]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                  <span>{meta.criteria}</span>
                  <span>{item.status}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {meta.title}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {meta.summary}
                </p>
              </button>
            );
          })}
        </div>

        {/* Editor / Preview Column */}
        <div className="lg:col-span-8 print-surface rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] flex flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="no-print p-4 border-b border-slate-200 dark:border-[#182235] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{policy.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Source: {policy.source} · Updated {policy.lastUpdated} · Owner: {policy.owner}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="policy-status" className="sr-only">Policy approval status</label>
                <select
                  id="policy-status"
                  value={policy.status}
                  onChange={(e) =>
                    updatePolicy(selectedKey, { status: e.target.value as PolicyDraft['status'] })
                  }
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white"
                >
                  <option value="Draft">Draft</option>
                  <option value="In Review">In Review</option>
                  <option value="Approved">Approved</option>
                </select>
                <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#0b111e] border border-slate-200 dark:border-[#1f2d45]">
                  <button
                    type="button"
                    onClick={() => setViewMode('edit')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                      viewMode === 'edit' ? 'bg-white dark:bg-[#1a2740] text-slate-900 dark:text-white' : 'text-slate-500'
                    }`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                      viewMode === 'preview' ? 'bg-white dark:bg-[#1a2740] text-slate-900 dark:text-white' : 'text-slate-500'
                    }`}
                  >
                    Preview
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="policy-context" className="sr-only">Additional context for draft</label>
              <input
                id="policy-context"
                type="text"
                value={extraContext}
                onChange={(e) => setExtraContext(e.target.value)}
                placeholder="Optional custom requirements (e.g. AWS IAM SSO, ISO retention, contractor rules)..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0b111e] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerate()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{generating ? 'Drafting...' : `Regenerate (${aiStatus.mode === 'live' ? 'Gemini' : 'Demo'})`}</span>
              </button>
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}
          </div>

          {/* Content Pane */}
          <div className="flex-1 p-5">
            {viewMode === 'edit' ? (
              <div className="no-print">
                <label htmlFor="policy-editor" className="sr-only">Policy Markdown content</label>
                <textarea
                  id="policy-editor"
                  value={policy.content}
                  onChange={(e) => updatePolicy(selectedKey, { content: e.target.value })}
                  rows={22}
                  className="w-full font-mono text-xs leading-relaxed p-4 rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#080d16] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            ) : (
              <SafeMarkdown content={policy.content} />
            )}

            {/* Always print formatted markdown preview */}
            {viewMode === 'edit' && (
              <div className="hidden print-only">
                <SafeMarkdown content={policy.content} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
