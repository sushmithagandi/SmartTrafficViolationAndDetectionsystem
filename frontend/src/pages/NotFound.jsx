import { ArrowLeft, MapPinOff } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 p-6 dark:bg-slate-950">
      <div className="max-w-md text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-cyan-400">
          <MapPinOff className="size-8" />
        </div>
        <h1 className="mt-5 text-5xl font-bold tracking-tight">404</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          This page is not part of the traffic console.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-500"
        >
          <ArrowLeft className="size-4" /> Return to dashboard
        </Link>
      </div>
    </div>
  )
}
