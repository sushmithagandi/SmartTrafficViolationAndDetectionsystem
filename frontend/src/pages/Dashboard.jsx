import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  Database,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import StatCard from '../components/StatCard'
import { useAuth } from '../context/AuthContext'
import useBackendHealth from '../hooks/useBackendHealth'

const PHASES = [
  { name: 'Phase 1 · Foundation, database & auth', status: 'done', detail: 'Backend, schema, JWT auth, React shell' },
  { name: 'Phase 2 · Detection, tracking & video pipeline', status: 'next', detail: 'YOLO11 + ByteTrack + uploads' },
  { name: 'Phase 3 · Custom helmet & plate models', status: 'planned', detail: 'Dataset prep, training, evaluation' },
  { name: 'Phase 4 · Violation engines', status: 'planned', detail: 'Helmet, triple riding, red light, wrong side' },
  { name: 'Phase 5 · Multi-frame verification research', status: 'planned', detail: 'Temporal consistency + comparison study' },
  { name: 'Phase 6 · ANPR & evidence packages', status: 'planned', detail: 'OCR, clips, SHA-256 integrity' },
  { name: 'Phase 7 · Full API & review workflow', status: 'planned', detail: 'Jobs, violations, review history' },
  { name: 'Phase 8 · Analytics dashboards', status: 'planned', detail: 'Charts, filters, evidence gallery' },
]

export default function Dashboard() {
  const { user } = useAuth()
  const { data, error, loading, lastChecked, refresh } = useBackendHealth()

  const apiValue = loading ? '…' : error ? 'Offline' : data?.status === 'ok' ? 'Online' : 'Degraded'
  const dbValue = loading ? '…' : data?.database === 'connected' ? 'Connected' : 'Unavailable'

  const now = new Date()
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = user?.name?.split(' ')[0] || 'Administrator'

  return (
    <div className="animate-fade-up space-y-6">
      {/* Header */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 ring-1 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300">
              <Sparkles className="size-3.5" /> Phase 1 complete
            </p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              {greeting}, {firstName}.
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              The foundation is running: FastAPI, MySQL schema, JWT authentication and this
              React console are connected. Computer vision modules arrive in Phase 2.
            </p>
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
              onClick={refresh}
              className="mt-1 inline-flex items-center gap-1.5 font-semibold text-cyan-600 hover:text-cyan-500 dark:text-cyan-400"
            >
              Refresh status <ArrowRight className="size-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Live system status — all values come from the API, never mocked */}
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
          icon={Server}
          label="Application"
          value={data ? 'v1.0.0' : '—'}
          hint={data?.app || 'Smart Traffic Violation Detection System'}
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
          {/* Real backend response */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-base font-bold tracking-tight">Live backend response</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Directly from <code className="font-mono text-[11px]">/api/health</code>.
            </p>
            <pre className="mt-4 max-h-56 overflow-auto rounded-xl bg-slate-950 p-4 text-[11px] leading-relaxed text-cyan-200 ring-1 ring-slate-800">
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
