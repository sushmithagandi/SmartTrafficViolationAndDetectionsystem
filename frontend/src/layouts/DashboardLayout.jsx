import {
  AlertTriangle,
  BarChart3,
  Car,
  ClipboardCheck,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { useAuth } from '../context/AuthContext'
import useBackendHealth from '../hooks/useBackendHealth'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/live', label: 'Live Monitoring', icon: Video, phase: 'P2' },
  { to: '/violations', label: 'Violations', icon: AlertTriangle, phase: 'P4' },
  { to: '/evidence', label: 'Evidence Gallery', icon: Image, phase: 'P6' },
  { to: '/vehicles', label: 'Vehicle Records', icon: Car, phase: 'P2' },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, phase: 'P5' },
  { to: '/review', label: 'Review Panel', icon: ClipboardCheck, phase: 'P7' },
]

const TITLES = {
  '/': 'Command Center',
  '/live': 'Live Monitoring',
  '/violations': 'Violation Management',
  '/evidence': 'Evidence Gallery',
  '/vehicles': 'Vehicle Records',
  '/analytics': 'Analytics & Research',
  '/review': 'Review Panel',
}

function HealthPill() {
  const { data, error, lastChecked } = useBackendHealth()
  let dot = 'bg-slate-400'
  let text = 'Checking API'
  let classes = 'text-slate-600 dark:text-slate-300'

  if (error) {
    dot = 'bg-rose-500'
    text = 'API Offline'
    classes = 'text-rose-600 dark:text-rose-400'
  } else if (data) {
    const healthy = data.status === 'ok' && data.database === 'connected'
    dot = healthy ? 'bg-emerald-500' : 'bg-amber-500'
    text = healthy ? 'API Online' : 'Database Degraded'
    classes = healthy
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-amber-700 dark:text-amber-400'
  }

  return (
    <div
      className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold sm:flex dark:border-slate-800 dark:bg-slate-900"
      title={lastChecked ? `Last checked ${lastChecked.toLocaleTimeString()}` : 'Checking backend'}
    >
      <span className={`relative flex size-2 ${dot}`}>
        <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${dot}`} />
        <span className={`relative inline-flex size-2 rounded-full ${dot}`} />
      </span>
      <span className={classes}>{text}</span>
    </div>
  )
}

export default function DashboardLayout() {
  const [open, setOpen] = useState(false)
  const { user, logout } = useAuth()
  const location = useLocation()
  const title = TITLES[location.pathname] || 'SmartTraffic'

  const initials = (user?.name || 'U')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5 dark:border-slate-800">
        <Logo />
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="size-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
          Operations
        </p>
        {NAV_ITEMS.map(({ to, label, icon: Icon, end, phase }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              [
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                isActive
                  ? 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300 dark:ring-cyan-500/20'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white',
              ].join(' ')
            }
          >
            <Icon className="size-[18px] shrink-0" />
            <span className="flex-1">{label}</span>
            {phase && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {phase}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-3 border-t border-slate-200/80 p-4 dark:border-slate-800">
        <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <span>Academic decision-support prototype. All detections require human review.</span>
        </div>
        <p className="text-center text-[10px] font-medium uppercase tracking-widest text-slate-400 dark:text-slate-600">
          Phase 4–5 · Verification live v3.0
        </p>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {open && (
        <button
          type="button"
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 border-r border-slate-200/80 bg-white transition-transform duration-300 lg:translate-x-0 dark:border-slate-800 dark:bg-slate-950 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebar}
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-xl md:px-6 dark:border-slate-800 dark:bg-slate-950/80">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600 lg:hidden dark:border-slate-800 dark:text-slate-300"
            aria-label="Open navigation"
          >
            <Menu className="size-4" />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-white">
              {title}
            </h1>
            <p className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
              Deep learning · multi-frame verification · ANPR
            </p>
          </div>

          <HealthPill />
          <ThemeToggle />

          <div className="hidden items-center gap-3 border-l border-slate-200 pl-3 sm:flex dark:border-slate-800">
            <div className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-cyan-500 to-blue-700 text-xs font-bold text-white">
              {initials}
            </div>
            <div className="hidden leading-tight md:block">
              <p className="max-w-[140px] truncate text-xs font-semibold text-slate-900 dark:text-white">
                {user?.name}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                {user?.role}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:text-slate-400 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
          >
            <LogOut className="size-4" />
          </button>
        </header>

        <main className="mx-auto max-w-7xl p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
