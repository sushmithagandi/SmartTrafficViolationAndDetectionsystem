import {
  AlertCircle,
  BarChart3,
  Brain,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import StatCard from '../components/StatCard'
import { violationLabel } from '../components/ViolationBadges'
import api, { apiErrorMessage } from '../services/api'

const COLORS = ['#0891b2', '#e11d48', '#f59e0b', '#10b981', '#8b5cf6', '#64748b']
const TOOLTIP_STYLE = {
  background: '#0f172a',
  border: '1px solid rgba(148,163,184,0.2)',
  borderRadius: 12,
  color: '#e2e8f0',
  fontSize: 12,
}

function emptyState(title, detail) {
  return (
    <div className="grid h-56 place-items-center rounded-2xl border border-dashed border-slate-300 text-center dark:border-slate-700">
      <div>
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{title}</p>
        <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{detail}</p>
      </div>
    </div>
  )
}

export default function Analytics() {
  const [days, setDays] = useState(14)
  const [dashboard, setDashboard] = useState(null)
  const [daily, setDaily] = useState([])
  const [comparison, setComparison] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [dashRes, dailyRes, compareRes] = await Promise.all([
        api.get('/analytics/dashboard'),
        api.get('/analytics/daily', { params: { days } }),
        api.get('/analytics/verification'),
      ])
      setDashboard(dashRes.data)
      setDaily(dailyRes.data)
      setComparison(compareRes.data)
      setError('')
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load analytics.'))
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  const typeData = (dashboard?.by_type || []).map((item) => ({
    ...item,
    label: violationLabel(item.violation_type),
  }))
  const comparisonJobs = (comparison?.jobs || []).slice(0, 8).reverse().map((item) => ({
    ...item,
    name: `#${item.job_id}`,
  }))
  const totals = comparison?.totals || {}

  return (
    <div className="animate-fade-up space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 ring-1 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300">
            <BarChart3 className="size-3.5" /> Phase 5 · research analytics
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight">Analytics & comparison</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Charts are derived from real database rows. The comparison below shows how many single-frame
            triggers were suppressed by the multi-frame verifier — it is a measured count, not a claimed
            precision/recall score.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none focus:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/40"
          >
            <option value={7}>7 days</option>
            <option value={14}>14 days</option>
            <option value={30}>30 days</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:border-cyan-300 hover:text-cyan-600 dark:border-slate-800 dark:text-slate-300"
          >
            <RefreshCw className="size-4" /> Refresh
          </button>
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={BarChart3}
          label="Total violations"
          value={loading ? '…' : (dashboard?.violations ?? 0).toLocaleString()}
          hint="Persisted multi-frame events"
          tone="rose"
        />
        <StatCard
          icon={ShieldCheck}
          label="Pending review"
          value={loading ? '…' : (dashboard?.pending ?? 0).toLocaleString()}
          hint="Awaiting human decision"
          tone="amber"
        />
        <StatCard
          icon={TrendingDown}
          label="Suppressed triggers"
          value={loading ? '…' : (totals.suppressed_triggers ?? 0).toLocaleString()}
          hint="Single-frame hits rejected by temporal check"
          tone="emerald"
        />
        <StatCard
          icon={Brain}
          label="Verified runs"
          value={loading ? '…' : (comparison?.jobs?.length ?? 0).toLocaleString()}
          hint="Completed jobs with verification stats"
          tone="cyan"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="text-base font-bold">Violations and vehicles per day</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real daily counts over the selected window.
          </p>
          <div className="mt-5 h-72">
            {daily.some((point) => point.violations > 0 || point.vehicles > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Line type="monotone" dataKey="violations" stroke="#e11d48" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="vehicles" stroke="#0891b2" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              emptyState('No daily activity yet', 'Run an analysis and enable a violation rule to populate this chart.')
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="text-base font-bold">Violation distribution</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">By violation type in the database.</p>
          <div className="mt-5 h-72">
            {typeData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={typeData} dataKey="count" nameKey="label" innerRadius={58} outerRadius={92} paddingAngle={4}>
                    {typeData.map((entry, index) => (
                      <Cell key={entry.violation_type} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              emptyState('No violations recorded', 'Distribution appears when the verification engine stores a real event.')
            )}
          </div>
        </section>
      </div>

      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h3 className="text-base font-bold">Single-frame triggers vs multi-frame verified events</h3>
            <p className="max-w-3xl text-xs text-slate-500 dark:text-slate-400">
              Single-frame triggers are counted when a rule condition appears in one frame. Multi-frame events
              are stored only after temporal support. This is a suppression count, not a precision/recall claim.
            </p>
          </div>
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:bg-slate-950/40 dark:text-slate-400">
            {totals.note || 'Counts only. Precision/recall require annotated ground truth.'}
          </p>
        </div>

        <div className="mt-5 h-80">
          {comparisonJobs.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonJobs}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="single_frame_triggers" name="Single-frame triggers" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="multi_frame_events" name="Multi-frame events" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="suppressed_triggers" name="Suppressed" fill="#64748b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            emptyState('No verification runs yet', 'Complete a video job with rules enabled to compare baseline and multi-frame counts.')
          )}
        </div>
      </section>
    </div>
  )
}
