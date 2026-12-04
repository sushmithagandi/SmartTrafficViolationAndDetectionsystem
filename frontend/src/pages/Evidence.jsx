import { AlertCircle, Fingerprint, Image as ImageIcon, RefreshCw, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  ReviewStatusBadge,
  ViolationTypeBadge,
  formatConfidence,
  formatDateTime,
  violationLabel,
} from '../components/ViolationBadges'
import { useAuth } from '../context/AuthContext'
import api, { apiErrorMessage, mediaUrl } from '../services/api'

const PAGE_SIZE = 24

export default function Evidence() {
  const { token } = useAuth()
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/violations', {
        params: { limit: PAGE_SIZE, offset: 0 },
      })
      setItems(data.items.filter((item) => item.evidence_url))
      setTotal(data.total)
      setError('')
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load the evidence gallery.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="animate-fade-up space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-violet-700 ring-1 ring-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300">
            <ImageIcon className="size-3.5" /> Phase 6 · evidence integrity
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight">Evidence gallery</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            The best verified frame captured for each event, with a SHA-256 integrity hash of the
            stored JPEG. Plate crops and video clips arrive with the ANPR phase.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:border-cyan-300 hover:text-cyan-600 dark:border-slate-800 dark:text-slate-300"
        >
          <RefreshCw className="size-4" /> Refresh
        </button>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          Loading evidence…
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <ImageIcon className="mx-auto size-8 text-slate-300 dark:text-slate-600" />
          <h3 className="mt-3 text-sm font-bold">No evidence frames yet</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Evidence is created only when a temporally verified violation is stored. Enable a rule
            on a camera configuration and run a matching clip; nothing is pre-seeded.
          </p>
          <p className="mt-3 text-[11px] text-slate-400">
            {total} violation record{total === 1 ? '' : 's'} in the database
          </p>
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className="group overflow-hidden rounded-3xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-cyan-500/40"
            >
              <div className="relative">
                <img
                  src={mediaUrl(item.evidence_url, token)}
                  alt={`${violationLabel(item.violation_type)} evidence`}
                  loading="eager"
                  className="aspect-video w-full object-cover"
                />
                <div className="absolute left-3 top-3">
                  <ViolationTypeBadge type={item.violation_type} />
                </div>
                <div className="absolute right-3 top-3">
                  <ReviewStatusBadge status={item.verification_status} />
                </div>
              </div>
              <div className="space-y-2 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                    Event #{item.id}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatConfidence(item.confidence_score)}
                  </span>
                </div>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {item.video_name || item.camera_name || 'Unknown source'} ·{' '}
                  {formatDateTime(item.event_timestamp)}
                </p>
                {item.evidence_sha256 && (
                  <p className="flex items-center gap-1.5 truncate font-mono text-[10px] text-slate-400">
                    <Fingerprint className="size-3 shrink-0" /> {item.evidence_sha256.slice(0, 24)}…
                  </p>
                )}
              </div>
            </button>
          ))}
        </section>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close evidence"
            className="absolute inset-0"
            onClick={() => setSelected(null)}
          />
          <div className="relative z-10 w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ViolationTypeBadge type={selected.violation_type} />
                <ReviewStatusBadge status={selected.verification_status} />
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <img
              src={mediaUrl(selected.evidence_url, token)}
              alt="Evidence frame"
              className="max-h-[65vh] w-full bg-slate-950 object-contain"
            />
            <div className="grid gap-3 p-4 text-xs sm:grid-cols-2">
              <p className="text-slate-500 dark:text-slate-400">
                Event #{selected.id} · Track #{selected.tracking_id ?? '—'} ·{' '}
                {selected.observation_count} frames
              </p>
              <p className="text-slate-500 sm:text-right dark:text-slate-400">
                {formatDateTime(selected.event_timestamp)}
              </p>
              {selected.evidence_sha256 && (
                <p className="break-all font-mono text-[10px] text-slate-400 sm:col-span-2">
                  SHA-256: {selected.evidence_sha256}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
