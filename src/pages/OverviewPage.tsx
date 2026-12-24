import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ArrowRight, Calendar, AlertTriangle, Clock } from 'lucide-react';
import { useCompliance } from '../context/ComplianceContext';
import {
  calculateCategorySummaries,
  daysUntil,
  formatRelativeTime,
  formatShortDate,
  getEvidenceExpirationState,
  isTaskOverdue,
} from '../utils/compliance';
import { createInitialState } from '../data/seedData';
import { StatusText, getEvidenceTone, getSeverityTone } from '../components/StatusText';

const SAMPLE_TIMESTAMPS = new Set(createInitialState().readinessHistory.map((p) => p.recordedAt));

export function OverviewPage() {
  const { state, metrics, openCopilot } = useCompliance();

  const categorySummaries = useMemo(
    () =>
      calculateCategorySummaries(
        state.controls,
        state.profile.applicableCategories,
        state.evidence
      ),
    [state.controls, state.profile.applicableCategories, state.evidence]
  );

  // Use real saved monthly snapshots from state.readinessHistory
  const trendData = useMemo(
    () => state.readinessHistory,
    [state.readinessHistory]
  );

  // Seeded points keep their fixed timestamps; a saved snapshot always gets a new one.
  const sampleMonths = trendData.filter((p) => SAMPLE_TIMESTAMPS.has(p.recordedAt)).map((p) => p.month);

  const categoryChartData = useMemo(
    () =>
      categorySummaries
        .filter((c) => c.applicable)
        .map((c) => ({
          name: c.code === 'CC' ? 'Security' : c.category.replace('Processing Integrity', 'Integrity'),
          readiness: c.readinessPercent,
          evidence: c.evidenceCoveragePercent,
        })),
    [categorySummaries]
  );

  const expiringEvidence = useMemo(
    () =>
      state.evidence
        .map((e) => ({ item: e, expState: getEvidenceExpirationState(e), days: daysUntil(e.expirationDate) }))
        .filter((x) => x.expState !== 'Valid')
        .sort((a, b) => a.days - b.days)
        .slice(0, 4),
    [state.evidence]
  );

  const upcomingTasks = useMemo(
    () =>
      state.tasks
        .filter((t) => t.status !== 'Completed')
        .slice(0, 4),
    [state.tasks]
  );

  const draftGaps = useMemo(
    () => state.gaps.filter((g) => g.status === 'Draft').slice(0, 3),
    [state.gaps]
  );

  const isDark = state.theme === 'dark';
  const gridColor = isDark ? '#1a2538' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      {/* Page Intro Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {state.profile.name}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {state.profile.framework} · {state.profile.cloudEnvironment} · Observation window {state.profile.observationWindowMonths} months
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/gap-analysis"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] bg-white dark:bg-[#0f1624] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] transition-colors whitespace-nowrap"
          >
            <span>Run gap analysis</span>
          </Link>
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-cyan-600 text-white hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors whitespace-nowrap"
          >
            <span>Export report</span>
          </Link>
        </div>
      </div>

      {/* Primary KPI Strip (6 Clean Flat Metric Panels) */}
      <section aria-label="Key readiness metrics" className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        {/* Dominant Focal Anchor: Readiness Score */}
        <div className="rounded-xl border border-cyan-500/40 dark:border-cyan-500/35 bg-white dark:bg-[#0f1829] p-4 sm:p-5 flex flex-col justify-between">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">Readiness Score</p>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
              {metrics.readinessScore}%
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap truncate" title="Internal planning estimate only — not SOC 2 certification">
            Internal planning est.
          </p>
        </div>

        <Link
          to="/controls"
          className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] hover:border-slate-300 dark:hover:border-[#2a3b58] transition-colors p-4 sm:p-5 flex flex-col justify-between"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">Total Controls</p>
          <span className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.totalControls}
          </span>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
            {state.profile.applicableCategories.length}{' '}
            {state.profile.applicableCategories.length === 1 ? 'category' : 'categories'} in scope
          </p>
        </Link>

        <Link
          to="/controls"
          className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] hover:border-slate-300 dark:hover:border-[#2a3b58] transition-colors p-4 sm:p-5 flex flex-col justify-between"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">Implemented</p>
          <span className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {metrics.implementedControls}
          </span>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap truncate">
            {metrics.totalControls > 0
              ? `${Math.round((metrics.implementedControls / metrics.totalControls) * 100)}% complete`
              : '0% complete'}
          </p>
        </Link>

        <Link
          to="/evidence"
          className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] hover:border-slate-300 dark:hover:border-[#2a3b58] transition-colors p-4 sm:p-5 flex flex-col justify-between"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">Pending Evidence</p>
          <span className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {metrics.pendingEvidence}
          </span>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap truncate">
            {metrics.evidenceCoveragePercent}% verified
          </p>
        </Link>

        <Link
          to="/risks"
          className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] hover:border-slate-300 dark:hover:border-[#2a3b58] transition-colors p-4 sm:p-5 flex flex-col justify-between"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">Open Risks</p>
          <span className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.openRisks}
          </span>
          <p className="mt-2 text-xs text-rose-600 dark:text-rose-400 font-mono tabular-nums whitespace-nowrap truncate">
            {metrics.criticalRisks} critical
          </p>
        </Link>

        <Link
          to="/gap-analysis"
          className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] hover:border-slate-300 dark:hover:border-[#2a3b58] transition-colors p-4 sm:p-5 flex flex-col justify-between"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">Critical Gaps</p>
          <span className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {metrics.criticalGaps}
          </span>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap truncate">
            {metrics.overdueTasks} overdue {metrics.overdueTasks === 1 ? 'task' : 'tasks'}
          </p>
        </Link>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Readiness Trend */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Readiness Trend</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Monthly internal estimate vs unexpired verified evidence (%)
                {sampleMonths.length > 0 &&
                  `. ${
                    sampleMonths.length === 1
                      ? `${sampleMonths[0]} is`
                      : `${sampleMonths[0]} to ${sampleMonths[sampleMonths.length - 1]} are`
                  } sample data.`}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-cyan-500 inline-block" aria-hidden="true" />
                Readiness
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-blue-500 inline-block" aria-hidden="true" />
                Evidence
              </span>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="readinessFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="evidenceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="month" stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis
                  domain={[0, 100]}
                  stroke={tickColor}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0f1624' : '#ffffff',
                    borderColor: isDark ? '#24324a' : '#cbd5e1',
                    borderRadius: 8,
                    fontSize: 12,
                    color: isDark ? '#e2e8f0' : '#0f172a',
                  }}
                  formatter={(value) => [`${value}%`, '']}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  name="Readiness Score"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  fill="url(#readinessFill)"
                />
                <Area
                  type="monotone"
                  dataKey="evidenceCoverage"
                  name="Evidence Coverage"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#evidenceFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6">
          <div className="flex items-baseline justify-between gap-2 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Category Breakdown</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Applicable Trust Services progress (%)
              </p>
            </div>
            <Link
              to="/trust-services"
              className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
            >
              View all
            </Link>
          </div>
          {categoryChartData.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
              No applicable categories selected in Settings.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="name" stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis
                    domain={[0, 100]}
                    stroke={tickColor}
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0f1624' : '#ffffff',
                      borderColor: isDark ? '#24324a' : '#cbd5e1',
                      borderRadius: 8,
                      fontSize: 12,
                      color: isDark ? '#e2e8f0' : '#0f172a',
                    }}
                    formatter={(value) => [`${value}%`, '']}
                  />
                  <Bar dataKey="readiness" name="Readiness" fill="#06b6d4" radius={[4, 4, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="evidence" name="Evidence" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Operational Insights Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Expiring Evidence Alerts */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Evidence Alerts</span>
            </h3>
            <Link to="/evidence" className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap">
              Manage
            </Link>
          </div>
          {expiringEvidence.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
              All logged evidence artifacts are outside the 30-day renewal window.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-[#182235]">
              {expiringEvidence.map(({ item, expState, days }) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {item.id} · {days < 0 ? `${Math.abs(days)}d overdue` : `Due in ${days}d`}
                      </p>
                    </div>
                    <StatusText label={expState} tone={getEvidenceTone(expState)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* AI Recommendations */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-cyan-500" />
              <span>Draft Recommendations</span>
            </h3>
            <Link to="/gap-analysis" className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap">
              Review all
            </Link>
          </div>
          {draftGaps.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
              No pending draft gap findings. Run AI Gap Analysis to scan current controls.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-[#182235] flex-1">
              {draftGaps.map((gap) => (
                <li key={gap.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {gap.linkedControlId || gap.category}
                    </span>
                    <StatusText label={gap.severity} tone={getSeverityTone(gap.severity)} />
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                    {gap.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {gap.issueSummary}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => openCopilot('Summarize our top compliance gaps and what we should fix first.')}
            className="mt-4 inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#24324a] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152035] transition-colors"
          >
            <span>Ask Aegis Copilot to prioritize</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Upcoming Audit Deadlines */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-500" />
              <span>Upcoming Deadlines</span>
            </h3>
            <Link to="/timeline" className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap">
              Timeline
            </Link>
          </div>
          {upcomingTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6">
              All scheduled audit preparation milestones are completed.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-[#182235]">
              {upcomingTasks.map((task) => {
                const overdue = isTaskOverdue(task);
                return (
                  <li key={task.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {task.owner} · {task.phase}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                          overdue ? 'text-rose-600 dark:text-rose-400 font-medium' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {overdue ? 'Overdue' : formatShortDate(task.dueDate)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Recent Activity Feed */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1a2538] bg-white dark:bg-[#0f1624] p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">Recent Activity</h3>
        <ul className="divide-y divide-slate-100 dark:divide-[#182235]">
          {state.activity.slice(0, 6).map((ev) => (
            <li key={ev.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
              <div className="text-slate-700 dark:text-slate-300">
                <span className="font-medium text-slate-900 dark:text-white">{ev.actor}</span>{' '}
                <span className="text-slate-500 dark:text-slate-400">{ev.action}</span>{' '}
                <span className="font-medium text-slate-900 dark:text-slate-100">{ev.target}</span>
                <span className="text-slate-400 dark:text-slate-500 mx-2">·</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{ev.area}</span>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {formatRelativeTime(ev.timestamp)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
