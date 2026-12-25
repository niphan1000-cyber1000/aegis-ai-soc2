import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  ShieldCheck,
  Library,
  FolderLock,
  ScanSearch,
  AlertTriangle,
  FileText,
  CalendarClock,
  FileBarChart2,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  MessageSquareText,
  Sun,
  Moon,
  Shield,
  Siren,
} from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import { DEFAULT_ORG_AVATAR } from '../data/seedData';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/trust-services', label: 'Trust Services', icon: ShieldCheck },
  { to: '/controls', label: 'Control Library', icon: Library },
  { to: '/evidence', label: 'Evidence Vault', icon: FolderLock },
  { to: '/incidents', label: 'Incidents & RCA', icon: Siren },
  { to: '/gap-analysis', label: 'AI Gap Analysis', icon: ScanSearch },
  { to: '/risks', label: 'Risk Register', icon: AlertTriangle },
  { to: '/policies', label: 'Policy Generator', icon: FileText },
  { to: '/timeline', label: 'Audit Timeline', icon: CalendarClock },
  { to: '/reports', label: 'Report Center', icon: FileBarChart2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Overview',
  '/trust-services': 'Trust Services',
  '/controls': 'Control Library',
  '/evidence': 'Evidence Vault',
  '/incidents': 'Incidents & RCA',
  '/gap-analysis': 'AI Gap Analysis',
  '/risks': 'Risk Register',
  '/policies': 'Policy Generator',
  '/timeline': 'Audit Timeline',
  '/reports': 'Report Center',
  '/settings': 'Settings',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, metrics, openCopilot, setTheme, toasts, dismissToast } = useCompliance();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const location = useLocation();

  const currentPageTitle = location.pathname.startsWith('/incidents/')
    ? 'Root Cause Analysis'
    : ROUTE_TITLES[location.pathname] || 'Command Center';

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen) setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const initials = state.profile.securityLead
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#080d16] text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm lg:hidden no-print"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        aria-label="Primary sidebar navigation"
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col border-r border-slate-200 dark:border-[#182235] bg-white dark:bg-[#0b111e] transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Row */}
        <div className={`h-16 flex items-center border-b border-slate-200 dark:border-[#182235] shrink-0 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          <NavLink
            to="/"
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-md"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shrink-0">
              <Shield className="w-4 h-4" />
            </span>
            {!collapsed && (
              <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
                Aegis AI
              </span>
            )}
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                  collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
                } ${
                  isActive
                    ? 'bg-cyan-50 dark:bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#131d31] hover:text-slate-900 dark:hover:text-slate-100'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Footer Collapse & Profile */}
        <div className="border-t border-slate-200 dark:border-[#182235] p-3 space-y-3 shrink-0">
          {!collapsed && (
            <div className="flex items-center gap-2.5 px-1">
              {!avatarError ? (
                <img
                  src={DEFAULT_ORG_AVATAR}
                  alt={state.profile.securityLead}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-[#24324a] shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-cyan-600/20 text-cyan-600 dark:text-cyan-300 text-xs font-semibold flex items-center justify-center shrink-0">
                  {initials || 'SL'}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {state.profile.securityLead}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {state.profile.name}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`hidden lg:flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#131d31] hover:text-slate-900 dark:hover:text-slate-200 transition-colors ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Collapse menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Clean breadcrumb left + primary actions right) */}
        <header className="no-print sticky top-0 z-30 h-16 flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-[#182235] bg-white/90 dark:bg-[#080d16]/90 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131d31]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap truncate max-w-[180px]">
                {state.profile.framework}
              </span>
              <span className="hidden sm:inline text-slate-400 dark:text-slate-600" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white whitespace-nowrap truncate">
                {currentPageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTheme(state.theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${state.theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#131d31] border border-transparent hover:border-slate-200 dark:hover:border-[#24324a] transition-colors shrink-0"
            >
              {state.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => openCopilot()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
              <span>Aegis Copilot</span>
            </button>
          </div>
        </header>

        {/* Main Scroll Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Subtle Demo Data & Readiness Scope Notice */}
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-[#182235] text-xs text-slate-500 dark:text-slate-400">
            <span>
              Demo workspace · Sample data only
              <span className="hidden sm:inline"> · Do not upload confidential evidence · Not an official SOC 2 certification tool</span>
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {metrics.daysUntilAudit >= 0
                ? `Target audit in ${metrics.daysUntilAudit}d`
                : `${Math.abs(metrics.daysUntilAudit)}d past target date`}
            </span>
          </div>

          {children}
        </main>
      </div>

      {/* Toast Notification Stack */}
      <div
        className="no-print fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium shadow-lg backdrop-blur-md ${
              toast.tone === 'success'
                ? 'bg-white/95 dark:bg-[#0f1624]/95 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : toast.tone === 'error'
                ? 'bg-white/95 dark:bg-[#0f1624]/95 border-rose-500/40 text-rose-700 dark:text-rose-300'
                : 'bg-white/95 dark:bg-[#0f1624]/95 border-slate-300 dark:border-[#24324a] text-slate-800 dark:text-slate-200'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
