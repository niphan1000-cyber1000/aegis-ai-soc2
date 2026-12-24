import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Shield, Loader2, Trash2 } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import { askAegisCopilot } from '../services/aiService';
import { generateId } from '../utils/compliance';
import { SafeMarkdown } from './SafeMarkdown';

const QUICK_PROMPTS = [
  'Summarize our critical compliance gaps',
  'Which evidence items are expiring or missing?',
  'Explain SOC 2 Type I vs Type II',
  'Prioritize our top open risks',
  'Which security policies should we finalize first?',
];

export function AegisCopilotDrawer() {
  const {
    state,
    aiStatus,
    aiStatusLoading,
    copilotOpen,
    copilotSeedPrompt,
    copilotMessages,
    setCopilotMessages,
    closeCopilot,
    clearCopilotSeed,
  } = useCompliance();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!copilotOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCopilot();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [copilotOpen, closeCopilot]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [copilotMessages, loading]);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || loading) return;

    const userMsg = {
      id: generateId('MSG'),
      role: 'user' as const,
      content: prompt,
      timestamp: new Date().toISOString(),
    };

    setCopilotMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const result = await askAegisCopilot(prompt, copilotMessages, state);
      setCopilotMessages((prev) => [
        ...prev,
        {
          id: generateId('MSG'),
          role: 'assistant',
          content: result.reply,
          timestamp: new Date().toISOString(),
          source: result.source,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retrieve Copilot response.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (copilotOpen && copilotSeedPrompt) {
      const seed = copilotSeedPrompt;
      clearCopilotSeed();
      void sendMessage(seed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copilotOpen, copilotSeedPrompt]);

  if (!copilotOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Aegis Copilot assistant"
    >
      <div className="w-full max-w-md h-full flex flex-col border-l border-slate-200 dark:border-[#1f2d45] bg-white dark:bg-[#0b111e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-[#182235] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-cyan-600/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Aegis Copilot
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {aiStatusLoading
                  ? 'Checking AI backend...'
                  : aiStatus.mode === 'live'
                  ? `Live Gemini (${aiStatus.model})`
                  : 'Demo Simulation · Static local mode'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setCopilotMessages([
                  {
                    id: generateId('MSG'),
                    role: 'assistant',
                    content:
                      'Conversation cleared. Ask about controls, evidence, risks, or SOC 2 preparation.',
                    timestamp: new Date().toISOString(),
                  },
                ])
              }
              aria-label="Clear Copilot conversation"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={closeCopilot}
              aria-label="Close Aegis Copilot"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {copilotMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-cyan-600 text-white text-sm'
                    : 'bg-slate-100 dark:bg-[#111a2d] border border-slate-200 dark:border-[#1f2d45]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <SafeMarkdown content={msg.content} />
                )}
              </div>
              {msg.role === 'assistant' && msg.source && (
                <span
                  className={`mt-1 px-1 text-[10px] font-medium ${
                    msg.source === 'Live Gemini'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {msg.source} · Draft guidance requiring human review
                </span>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-2">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
              <span>Analyzing workspace compliance state...</span>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Quick Prompts */}
        <div className="px-5 py-2 border-t border-slate-100 dark:border-[#152033] flex gap-1.5 overflow-x-auto shrink-0">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-[#223048] text-[11px] text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-4 border-t border-slate-200 dark:border-[#182235] shrink-0"
        >
          <div className="flex items-end gap-2">
            <label htmlFor="copilot-input" className="sr-only">
              Ask Aegis Copilot
            </label>
            <textarea
              id="copilot-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Ask about gaps, controls, evidence, or policies..."
              className="flex-1 resize-none rounded-lg border border-slate-200 dark:border-[#24324a] bg-slate-50 dark:bg-[#0f1624] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message to Aegis Copilot"
              className="p-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-40 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">
            Never enter secrets or real confidential audit data. Output never certifies compliance.
          </p>
        </form>
      </div>
    </div>
  );
}
