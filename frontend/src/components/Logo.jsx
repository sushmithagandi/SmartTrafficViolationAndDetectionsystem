import { ScanLine } from 'lucide-react'

export default function Logo({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-700 shadow-lg shadow-cyan-500/25">
        <ScanLine className="size-5 text-white" strokeWidth={2.4} />
        <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-slate-950" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <p className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
            SmartTraffic
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-600 dark:text-cyan-400">
            Violation Intelligence
          </p>
        </div>
      )}
    </div>
  )
}
