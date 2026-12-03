import { ArrowLeft, Construction, ListChecks } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function PlaceholderPage({ icon: Icon = Construction, title, phase, summary, capabilities = [] }) {
  return (
    <div className="animate-fade-up space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        <div className="absolute -right-20 -top-20 size-64 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-700 text-white shadow-lg shadow-cyan-600/20">
            <Icon className="size-7" />
          </span>
          <div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.15em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {phase}
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">{title}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              {summary}
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <ListChecks className="size-4 text-cyan-500" /> Planned capabilities
          </h3>
          <ul className="mt-4 space-y-2.5">
            {capabilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600 dark:bg-slate-950/50 dark:text-slate-300"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-cyan-500" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col justify-between rounded-3xl border border-dashed border-slate-300 bg-slate-50/70 p-6 dark:border-slate-700 dark:bg-slate-900/40">
          <div>
            <h3 className="text-sm font-bold">Why this is not populated yet</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              This screen is intentionally free of mock records. It will be wired to real API
              data when its backend module is implemented and tested. The project is built in
              gated phases to keep every result reproducible.
            </p>
          </div>
          <Link
            to="/"
            className="mt-5 inline-flex w-fit items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <ArrowLeft className="size-4" /> Back to command center
          </Link>
        </section>
      </div>
    </div>
  )
}
