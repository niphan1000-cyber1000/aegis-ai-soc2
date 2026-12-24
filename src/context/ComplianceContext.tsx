import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ActivityEvent,
  AiBackendStatus,
  AppState,
  AuditTask,
  Control,
  CopilotMessage,
  EvidenceItem,
  GapFinding,
  OrgProfile,
  PolicyDraft,
  PolicyKey,
  RiskItem,
  ThemeMode,
} from '../types/compliance';
import { createInitialState } from '../data/seedData';
import {
  calculateDashboardMetrics,
  generateId,
  getEffectiveControls,
  recordReadinessSnapshot,
  validateAppState,
} from '../utils/compliance';
import { fetchAiStatus } from '../services/aiService';

const STORAGE_KEY = 'aegis_ai_soc2_demo_state_v1';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface ActionResult {
  ok: boolean;
  message?: string;
}

interface ComplianceContextValue {
  state: AppState;
  effectiveControls: Control[];
  metrics: ReturnType<typeof calculateDashboardMetrics>;
  aiStatus: AiBackendStatus;
  aiStatusLoading: boolean;
  copilotOpen: boolean;
  copilotSeedPrompt: string;
  copilotMessages: CopilotMessage[];
  setCopilotMessages: React.Dispatch<React.SetStateAction<CopilotMessage[]>>;
  openCopilot: (seedPrompt?: string) => void;
  closeCopilot: () => void;
  clearCopilotSeed: () => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  setTheme: (theme: ThemeMode) => void;
  updateProfile: (patch: Partial<OrgProfile>) => void;
  addControl: (control: Control) => ActionResult;
  updateControl: (id: string, patch: Partial<Control>) => void;
  deleteControl: (id: string) => void;
  addEvidence: (item: EvidenceItem) => ActionResult;
  updateEvidence: (id: string, patch: Partial<EvidenceItem>) => ActionResult;
  deleteEvidence: (id: string) => void;
  addRisk: (item: RiskItem) => void;
  updateRisk: (id: string, patch: Partial<RiskItem>) => void;
  deleteRisk: (id: string) => void;
  addTask: (item: AuditTask) => void;
  updateTask: (id: string, patch: Partial<AuditTask>) => void;
  deleteTask: (id: string) => void;
  replaceGapFindings: (findings: GapFinding[], append?: boolean) => void;
  updateGapStatus: (id: string, status: GapFinding['status']) => void;
  updatePolicy: (key: PolicyKey, patch: Partial<PolicyDraft>) => void;
  importDemoState: (rawJson: string) => { ok: boolean; message: string };
  resetDemoData: () => void;
}

function synchronizeDerivedState(base: AppState, recordSnapshot: boolean): AppState {
  const syncedControls = getEffectiveControls(base.controls, base.evidence);
  const metrics = calculateDashboardMetrics(
    base.profile,
    syncedControls,
    base.evidence,
    base.risks,
    base.tasks
  );
  return {
    ...base,
    controls: syncedControls,
    readinessHistory: recordSnapshot
      ? recordReadinessSnapshot(base.readinessHistory, metrics.readinessScore, metrics.evidenceCoveragePercent)
      : base.readinessHistory,
  };
}

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return synchronizeDerivedState(createInitialState(), true);
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateAppState(parsed);
    if (validated.ok) return synchronizeDerivedState(validated.state, true);
    return synchronizeDerivedState(createInitialState(), true);
  } catch {
    return synchronizeDerivedState(createInitialState(), true);
  }
}

const ComplianceContext = createContext<ComplianceContextValue | null>(null);

export function ComplianceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [aiStatusLoading, setAiStatusLoading] = useState(true);
  const [aiStatus, setAiStatus] = useState<AiBackendStatus>({
    available: false,
    configured: false,
    authRequired: false,
    mode: 'demo',
    model: 'Checking...',
    message: 'Checking AI backend availability.',
  });
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotSeedPrompt, setCopilotSeedPrompt] = useState('');
  const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>([
    {
      id: 'MSG-WELCOME',
      role: 'assistant',
      content:
        'Welcome to Aegis Copilot. Ask about your open control gaps, expiring evidence, risk priorities, SOC 2 concepts, or draft policy templates.\n\n*Guidance here supports internal readiness planning only and does not represent certification or audit approval.*',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist demo state safely in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browser contexts
    }
  }, [state]);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  // Probe server AI availability once on boot
  useEffect(() => {
    let active = true;
    setAiStatusLoading(true);
    fetchAiStatus()
      .then((status) => {
        if (active) setAiStatus(status);
      })
      .finally(() => {
        if (active) setAiStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = generateId('TST');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const appendActivity = useCallback(
    (
      prev: AppState,
      action: string,
      target: string,
      area: ActivityEvent['area'],
      actor?: string
    ): ActivityEvent[] => {
      const entry: ActivityEvent = {
        id: generateId('ACT'),
        timestamp: new Date().toISOString(),
        actor: actor || prev.profile.securityLead || 'Security Lead',
        action,
        target,
        area,
      };
      return [entry, ...prev.activity].slice(0, 20);
    },
    []
  );

  // Always derive live effective evidence status from linked evidence items
  const effectiveControls = useMemo(
    () => getEffectiveControls(state.controls, state.evidence),
    [state.controls, state.evidence]
  );

  const metrics = useMemo(
    () =>
      calculateDashboardMetrics(
        state.profile,
        state.controls,
        state.evidence,
        state.risks,
        state.tasks
      ),
    [state.profile, state.controls, state.evidence, state.risks, state.tasks]
  );

  const openCopilot = useCallback((seedPrompt?: string) => {
    if (seedPrompt) setCopilotSeedPrompt(seedPrompt);
    setCopilotOpen(true);
  }, []);

  const closeCopilot = useCallback(() => setCopilotOpen(false), []);
  const clearCopilotSeed = useCallback(() => setCopilotSeedPrompt(''), []);

  const setTheme = useCallback((theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<OrgProfile>) => {
      setState((prev) => {
        const next: AppState = {
          ...prev,
          profile: { ...prev.profile, ...patch },
          activity: appendActivity(prev, 'updated organization profile', patch.name || prev.profile.name, 'Settings'),
        };
        return synchronizeDerivedState(next, true);
      });
      notify('Organization settings saved.', 'success');
    },
    [appendActivity, notify]
  );

  const addControl = useCallback(
    (control: Control): ActionResult => {
      const normalized = control.id.trim().toUpperCase();
      if (state.controls.some((c) => c.id.trim().toUpperCase() === normalized)) {
        return { ok: false, message: `Control ID "${control.id.trim()}" already exists.` };
      }
      setState((prev) => {
        if (prev.controls.some((c) => c.id.trim().toUpperCase() === normalized)) {
          return prev;
        }
        const next: AppState = {
          ...prev,
          controls: [{ ...control, id: normalized, evidenceStatus: 'Missing' }, ...prev.controls],
          activity: appendActivity(prev, 'added control', `${normalized} ${control.name}`, 'Controls'),
        };
        return synchronizeDerivedState(next, true);
      });
      notify(`Control ${normalized} added.`, 'success');
      return { ok: true };
    },
    [appendActivity, notify, state.controls]
  );

  const updateControl = useCallback(
    (id: string, patch: Partial<Control>) => {
      setState((prev) => {
        const next: AppState = {
          ...prev,
          controls: prev.controls.map((c) =>
            c.id === id
              ? {
                  ...c,
                  ...patch,
                  id: c.id, // Immutable control ID prevents orphaned references
                }
              : c
          ),
          activity: appendActivity(prev, 'updated control', id, 'Controls'),
        };
        return synchronizeDerivedState(next, true);
      });
      notify(`Control ${id} updated.`, 'success');
    },
    [appendActivity, notify]
  );

  const deleteControl = useCallback(
    (id: string) => {
      setState((prev) => {
        const next: AppState = {
          ...prev,
          controls: prev.controls.filter((c) => c.id !== id),
          // Prevent orphaned references across linked collections
          evidence: prev.evidence.map((e) =>
            e.linkedControlIds.includes(id)
              ? { ...e, linkedControlIds: e.linkedControlIds.filter((cid) => cid !== id) }
              : e
          ),
          risks: prev.risks.map((r) =>
            r.linkedControlId === id ? { ...r, linkedControlId: undefined } : r
          ),
          gaps: prev.gaps.map((g) =>
            g.linkedControlId === id ? { ...g, linkedControlId: undefined } : g
          ),
          activity: appendActivity(prev, 'deleted control and cleared linked references', id, 'Controls'),
        };
        return synchronizeDerivedState(next, true);
      });
      notify(`Control ${id} removed.`, 'info');
    },
    [appendActivity, notify]
  );

  const addEvidence = useCallback(
    (item: EvidenceItem): ActionResult => {
      const validIds = new Set(state.controls.map((c) => c.id.toUpperCase()));
      const invalidLink = item.linkedControlIds.find((cid) => !validIds.has(cid.trim().toUpperCase()));
      if (invalidLink) {
        return { ok: false, message: `Referenced control "${invalidLink}" does not exist.` };
      }
      setState((prev) => {
        const next: AppState = {
          ...prev,
          evidence: [item, ...prev.evidence],
          activity: appendActivity(prev, 'logged evidence metadata', item.title, 'Evidence'),
        };
        return synchronizeDerivedState(next, true);
      });
      notify(`Evidence ${item.id} added and readiness recalculated.`, 'success');
      return { ok: true };
    },
    [appendActivity, notify, state.controls]
  );

  const updateEvidence = useCallback(
    (id: string, patch: Partial<EvidenceItem>): ActionResult => {
      if (patch.linkedControlIds) {
        const validIds = new Set(state.controls.map((c) => c.id.toUpperCase()));
        const invalidLink = patch.linkedControlIds.find((cid) => !validIds.has(cid.trim().toUpperCase()));
        if (invalidLink) {
          return { ok: false, message: `Referenced control "${invalidLink}" does not exist.` };
        }
      }
      setState((prev) => {
        const next: AppState = {
          ...prev,
          evidence: prev.evidence.map((e) => (e.id === id ? { ...e, ...patch, id: e.id } : e)),
          activity: appendActivity(prev, 'updated evidence record', id, 'Evidence'),
        };
        return synchronizeDerivedState(next, true);
      });
      notify(`Evidence ${id} updated and readiness recalculated.`, 'success');
      return { ok: true };
    },
    [appendActivity, notify, state.controls]
  );

  const deleteEvidence = useCallback(
    (id: string) => {
      setState((prev) => {
        const next: AppState = {
          ...prev,
          evidence: prev.evidence.filter((e) => e.id !== id),
          activity: appendActivity(prev, 'deleted evidence record', id, 'Evidence'),
        };
        return synchronizeDerivedState(next, true);
      });
      notify(`Evidence ${id} deleted and readiness recalculated.`, 'info');
    },
    [appendActivity, notify]
  );

  const addRisk = useCallback(
    (item: RiskItem) => {
      setState((prev) => ({
        ...prev,
        risks: [item, ...prev.risks],
        activity: appendActivity(prev, 'logged risk item', `${item.id} ${item.title}`, 'Risks'),
      }));
      notify(`Risk ${item.id} added.`, 'success');
    },
    [appendActivity, notify]
  );

  const updateRisk = useCallback(
    (id: string, patch: Partial<RiskItem>) => {
      setState((prev) => ({
        ...prev,
        risks: prev.risks.map((r) => (r.id === id ? { ...r, ...patch, id: r.id } : r)),
        activity: appendActivity(prev, 'updated risk item', id, 'Risks'),
      }));
      notify(`Risk ${id} updated.`, 'success');
    },
    [appendActivity, notify]
  );

  const deleteRisk = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        risks: prev.risks.filter((r) => r.id !== id),
        activity: appendActivity(prev, 'deleted risk item', id, 'Risks'),
      }));
      notify(`Risk ${id} deleted.`, 'info');
    },
    [appendActivity, notify]
  );

  const addTask = useCallback(
    (item: AuditTask) => {
      setState((prev) => ({
        ...prev,
        tasks: [...prev.tasks, item].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
        activity: appendActivity(prev, 'scheduled audit task', item.title, 'Timeline'),
      }));
      notify(`Task "${item.title}" added.`, 'success');
    },
    [appendActivity, notify]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<AuditTask>) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks
          .map((t) => (t.id === id ? { ...t, ...patch, id: t.id } : t))
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
        activity: appendActivity(prev, 'updated audit task', id, 'Timeline'),
      }));
      notify('Audit task updated.', 'success');
    },
    [appendActivity, notify]
  );

  const deleteTask = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
        activity: appendActivity(prev, 'removed audit task', id, 'Timeline'),
      }));
      notify('Audit task removed.', 'info');
    },
    [appendActivity, notify]
  );

  const replaceGapFindings = useCallback(
    (findings: GapFinding[], append = false) => {
      setState((prev) => ({
        ...prev,
        gaps: append ? [...findings, ...prev.gaps] : findings,
        activity: appendActivity(
          prev,
          `generated ${findings.length} draft gap finding(s)`,
          'AI Gap Analysis',
          'AI Analysis',
          findings[0]?.source === 'Live Gemini' ? 'Gemini AI' : 'Aegis Simulation'
        ),
      }));
    },
    [appendActivity]
  );

  const updateGapStatus = useCallback(
    (id: string, status: GapFinding['status']) => {
      setState((prev) => ({
        ...prev,
        gaps: prev.gaps.map((g) => (g.id === id ? { ...g, status } : g)),
        activity: appendActivity(prev, `marked gap ${status.toLowerCase()}`, id, 'AI Analysis'),
      }));
    },
    [appendActivity]
  );

  const updatePolicy = useCallback(
    (key: PolicyKey, patch: Partial<PolicyDraft>) => {
      setState((prev) => ({
        ...prev,
        policies: {
          ...prev.policies,
          [key]: {
            ...prev.policies[key],
            ...patch,
            lastUpdated: new Date().toISOString().slice(0, 10),
          },
        },
        activity: appendActivity(
          prev,
          'saved policy draft',
          prev.policies[key]?.title || key,
          'Policies'
        ),
      }));
    },
    [appendActivity]
  );

  const importDemoState = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      if (rawJson.length > 500_000) {
        return { ok: false, message: 'Import file exceeds 500 KB limit.' };
      }
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        const validated = validateAppState(parsed);
        if (!validated.ok) {
          return { ok: false, message: `Validation failed: ${validated.error}` };
        }
        setState(synchronizeDerivedState(validated.state, true));
        notify('Workspace demonstration data validated and imported.', 'success');
        return { ok: true, message: 'Imported successfully.' };
      } catch {
        return { ok: false, message: 'File could not be parsed as valid JSON.' };
      }
    },
    [notify]
  );

  const resetDemoData = useCallback(() => {
    const fresh = synchronizeDerivedState(createInitialState(), true);
    setState(fresh);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    notify('Demo dataset restored to initial baseline.', 'info');
  }, [notify]);

  const value: ComplianceContextValue = {
    state,
    effectiveControls,
    metrics,
    aiStatus,
    aiStatusLoading,
    copilotOpen,
    copilotSeedPrompt,
    copilotMessages,
    setCopilotMessages,
    openCopilot,
    closeCopilot,
    clearCopilotSeed,
    notify,
    toasts,
    dismissToast,
    setTheme,
    updateProfile,
    addControl,
    updateControl,
    deleteControl,
    addEvidence,
    updateEvidence,
    deleteEvidence,
    addRisk,
    updateRisk,
    deleteRisk,
    addTask,
    updateTask,
    deleteTask,
    replaceGapFindings,
    updateGapStatus,
    updatePolicy,
    importDemoState,
    resetDemoData,
  };

  return <ComplianceContext.Provider value={value}>{children}</ComplianceContext.Provider>;
}

export function useCompliance(): ComplianceContextValue {
  const ctx = useContext(ComplianceContext);
  if (!ctx) {
    throw new Error('useCompliance must be used within ComplianceProvider');
  }
  return ctx;
}
