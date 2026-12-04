import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  Database,
  Film,
  Gauge,
  Server,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import StatCard from '../components/StatCard'
import { useAuth } from '../context/AuthContext'
import useBackendHealth from '../hooks/useBackendHealth'
import api from '../services/api'

const PHASES = [
  { name: 'Phase 1 - Foundation, database & auth', status: 'done', detail: 'Backend, schema, JWT auth, React shell' },
  { name: 'Phase 2 - Detection, tracking & video pipeline', status: 'done', detail: 'YOLO11 + ByteTrack + annotated output' },
  { name: 'Phase 3 - Custom helmet & plate models', status: 'next', detail: 'Dataset prep, training, evaluation' },
  { name: 'Phase 4 - Violation engines', status: 'done', detail: 'Triple riding, wrong side, red light rules' },
  { name: 'Phase 5 - Multi-frame verification research', status: 'done', detail: 'Temporal support, suppression, comparison counts' },
  { name: 'Phase 6 - ANPR & evidence packages', status: 'planned', detail: 'OCR, clips, SHA-256 integrity' },
  { name: 'Phase 7 - Full API & review workflow', status: 'done', detail: 'Violations, reviews, analytics endpoints' },
  { name: 'Phase 8 - Analytics dashboards', status: 'done', detail: 'Charts, filters, evidence gallery' },
]

const JOB_BADGES = {
  queued: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
  processing: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300',
  completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  failed: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  cancelled: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

function timeAgo(value) {
  if (!value) return '—'
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

export default function Dashboard() {
  const { user } = useAuth()
  const { data, error, loading, lastChecked, refresh } = useBackendHealth()
  const [stats, setStats] = useState(null)
  const [summary, setSummary] = useState(null)
  const [statsError, setStatsError] = useState(false)

  const loadStats = useCallback(async () => {
    try {
      const [pipelineRes, summaryRes] = await Promise.all([
        api.get('/videos/stats'),
        api.get('/violations/summary').catch(() => ({ data: null })),
      ])
      setStats(pipelineRes.data)
      setSummary(summaryRes.data)
      setStatsError(false)
    } catch {
      setStatsError(true)
    }
  }, [])

  useEffect(() => {
    loadStats()
    const timer = setInterval(loadStats, 10_000)
    return () => clearInterval(timer)
  }, [loadStats])

  const refreshAll = () => {
    refresh()
    loadStats()
  }

  const apiValue = loading ? '…' : error ? 'Offline' : data?.status === 'ok' ? 'Online' : 'Degraded'
  const dbValue = loading ? '…' : data?.database === 'connected' ? 'Connected' : 'Unavailable'
  const latest = stats?.latest_job

  const now = new Date()
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = user?.name?.split(' ')[0] || 'Administrator'

  return (
    <div className="animate-fade-up space-y-6">
      {/* Header */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700 ring-1 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
              <Sparkles className="size-3.5" /> Phase 4–5 live
            </p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              {greeting}, {firstName}.
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Detection, tracking and multi-frame verification are live. Upload footage, run
              YOLO11n + ByteTrack, and review real violations that survived temporal checks.
              All values come from the database.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/live"
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-cyan-500"
              >
                <Video className="size-4" /> Open Live Monitoring
              </Link>
              <Link
                to="/vehicles"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition hover:border-cyan-300 hover:text-cyan-600 dark:border-slate-800 dark:text-slate-200"
              >
                <Car className="size-4" /> Vehicle records
              </Link>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/50">
            <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
              <Clock className="size-4 text-cyan-500" />
              {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {lastChecked ? `Health checked ${lastChecked.toLocaleTimeString()}` : 'Checking backend health…'}
            </span>
            <button
              type="button"
              onClick={refreshAll}
              className="mt-1 inline-flex items-center gap-1.5 font-semibold text-cyan-600 hover:text-cyan-500 dark:text-cyan-400"
            >
              Refresh status <ArrowRight className="size-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Pipeline statistics — measured from completed jobs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Car}
          label="Vehicles tracked"
          value={stats ? stats.vehicles.toLocaleString() : statsError ? '—' : '…'}
          hint={stats ? `${stats.cameras} camera / video source(s)` : 'Loading pipeline data'}
          tone="cyan"
        />
        <StatCard
          icon={Film}
          label="Frames processed"
          value={stats ? stats.frames_processed.toLocaleString() : statsError ? '—' : '…'}
          hint="Sum over completed analyses"
          tone="violet"
        />
        <StatCard
          icon={AlertTriangle}
          label="Violations"
          value={summary ? summary.total.toLocaleString() : statsError ? '—' : '…'}
          hint={summary ? `${summary.pending} pending · ${summary.verified} verified` : 'Loading violation summary'}
          tone="rose"
        />
        <StatCard
          icon={Activity}
          label="Completed runs"
          value={stats ? stats.completed.toLocaleString() : statsError ? '—' : '…'}
          hint={stats ? `${stats.processing} processing · ${stats.queued} queued · ${stats.failed} failed` : 'Waiting for backend'}
          tone={stats?.failed ? 'amber' : 'cyan'}
        />
      </section>

      {/* System status */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Activity}
          label="API status"
          value={apiValue}
          hint={error ? 'Start FastAPI on port 8000' : 'GET /api/health'}
          tone={error ? 'rose' : 'emerald'}
        />
        <StatCard
          icon={Database}
          label="MySQL database"
          value={dbValue}
          hint={data ? `Environment: ${data.environment}` : 'Waiting for response'}
          tone={data?.database === 'connected' ? 'emerald' : 'amber'}
        />
        <StatCard
          icon={ShieldCheck}
          label="Signed-in role"
          value={user?.role ? user.role.toUpperCase() : '—'}
          hint={user?.email || 'No active session'}
          tone="violet"
        />
        <StatCard
          icon={Cpu}
          label="Inference stack"
          value="YOLO11n + ByteTrack"
          hint="CPU by default · configurable with DEVICE"
          tone="cyan"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        {/* Implementation roadmap */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold tracking-tight">Implementation roadmap</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Phase-gated build — each stage is tested before the next begins.
              </p>
            </div>
            <Cpu className="size-5 text-slate-400" />
          </div>

          <ol className="mt-5 space-y-1">
            {PHASES.map((phase) => (
              <li key={phase.name} className="flex items-start gap-3 rounded-xl px-2 py-2.5">
                {phase.status === 'done' ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                ) : phase.status === 'next' ? (
                  <Circle className="mt-0.5 size-4 shrink-0 text-cyan-500" />
                ) : (
                  <Circle className="mt-0.5 size-4 shrink-0 text-slate-300 dark:text-slate-700" />
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-semibold ${
                      phase.status === 'planned'
                        ? 'text-slate-500 dark:text-slate-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {phase.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {phase.detail}
                  </p>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    phase.status === 'done'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                      : phase.status === 'next'
                        ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-400'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {phase.status === 'done' ? 'Done' : phase.status === 'next' ? 'Next' : 'Queued'}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-6">
          {/* Latest analysis, straight from the jobs table */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold tracking-tight">Latest analysis</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Newest row in <code className="font-mono text-[11px]">processing_jobs</code>.
                </p>
              </div>
              <Server className="size-5 text-slate-400" />
            </div>

            {!latest ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No analyses yet. Upload a traffic clip on the{' '}
                <Link to="/live" className="font-semibold text-cyan-600 dark:text-cyan-400">
                  Live Monitoring
                </Link>{' '}
                page to populate this card with real results.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                      {latest.video_name}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {latest.camera_name || 'Source'} · {timeAgo(latest.created_at)}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      JOB_BADGES[latest.status] || JOB_BADGES.cancelled
                    }`}
                  >
                    {latest.status}
                  </span>
                </div>

                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      latest.status === 'failed'
                        ? 'bg-rose-500'
                        : latest.status === 'completed'
                          ? 'bg-emerald-500'
                          : 'bg-cyan-500'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, latest.progress))}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-950/40">
                    <p className="font-bold text-slate-800 dark:text-slate-100">{Math.round(latest.progress)}%</p>
                    <p className="text-slate-500 dark:text-slate-400">progress</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-950/40">
                    <p className="font-bold text-slate-800 dark:text-slate-100">{latest.processed_frames}</p>
                    <p className="text-slate-500 dark:text-slate-400">frames</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-950/40">
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      {latest.stats?.unique_tracks ?? '—'}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">tracks</p>
                  </div>
                </div>

                <Link
                  to="/live"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-600 hover:text-cyan-500 dark:text-cyan-400"
                >
                  Inspect analysis <ArrowRight className="size-3.5" />
                </Link>
              </div>
            )}
          </section>

          {/* Real backend response */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-base font-bold tracking-tight">Live backend response</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Directly from <code className="font-mono text-[11px]">/api/health</code>.
            </p>
            <pre className="mt-4 max-h-52 overflow-auto rounded-xl bg-slate-950 p-4 text-[11px] leading-relaxed text-cyan-200 ring-1 ring-slate-800">
              {error
                ? 'Could not reach the API.\n\nCheck:\n  1. uvicorn is running on 127.0.0.1:8000\n  2. MySQL is running\n  3. backend/.env DATABASE_URL is correct'
                : loading
                  ? 'Loading…'
                  : JSON.stringify(data, null, 2)}
            </pre>
          </section>

          {/* Responsible use */}
          <section className="rounded-3xl border border-amber-200/80 bg-amber-50 p-6 dark:border-amber-500/20 dark:bg-amber-500/10">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                <ShieldCheck className="size-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Responsible-use policy
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300/90">
                  Detections are <strong>potential violations</strong>, not legal findings. No fines
                  are issued automatically. Evidence access is role-restricted and every review is
                  recorded in an audit trail.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
