import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  ReviewStatusBadge,
  ViolationTypeBadge,
  formatConfidence,
  formatDateTime,
  violationLabel,
} from '../components/ViolationBadges'
import StatCard from '../components/StatCard'
import { useAuth } from '../context/AuthContext'
import api, { apiErrorMessage, mediaUrl } from '../services/api'

export default function Review() {
  const { token, user } = useAuth()
  const [pending, setPending] = useState([])
  const [summary, setSummary] = useState(null)
  const [selected, setSelected] = useState(null)
  const [comment, setComment] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const canReview = user?.role === 'admin' || user?.role === 'reviewer'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [listRes, summaryRes] = await Promise.all([
        api.get('/violations', { params: { status: 'pending', limit: 25, offset: 0 } }),
        api.get('/violations/summary'),
      ])
      setPending(listRes.data.items)
      setSummary(summaryRes.data)
      setSelected((current) => {
        if (!listRes.data.items.length) return null
        if (current && listRes.data.items.some((item) => item.id === current.id)) {
          return current
        }
        return listRes.data.items[0]
      })
      setError('')
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load the review queue.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setComment('')
    setActionError('')
  }, [selected?.id])

  const act = async (status) => {
    if (!selected) return
    setSaving(true)
    setActionError('')
    try {
      await api.patch(`/violations/${selected.id}/review`, {
        status,
        comments: comment.trim() || null,
      })
      setComment('')
      await load()
    } catch (err) {
      setActionError(apiErrorMessage(err, 'Review could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="animate-fade-up space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700 ring-1 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
            <ClipboardCheck className="size-3.5" /> Phase 7 · human review
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight">Review panel</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Reviewers inspect the temporal evidence, then verify or reject. The system provides
            decision support only; it never issues automatic fines.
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

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={ShieldAlert} label="Pending queue" value={loading ? '…' : (summary?.pending ?? 0)} hint="Needs human decision" tone="amber" />
        <StatCard icon={CheckCircle2} label="Verified" value={loading ? '…' : (summary?.verified ?? 0)} hint="Reviewer confirmed" tone="emerald" />
        <StatCard icon={XCircle} label="Rejected" value={loading ? '…' : (summary?.rejected ?? 0)} hint="Reviewer rejected" tone="rose" />
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="px-2 text-sm font-bold">Pending queue</h3>
          <div className="mt-3 space-y-2">
            {loading ? (
              <p className="px-2 py-6 text-center text-xs text-slate-500">Loading…</p>
            ) : pending.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-slate-500">No pending violations. Good news for the queue.</p>
            ) : (
              pending.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className={`w-full rounded-2xl border p-3 text-left transition ${
                    selected?.id === item.id
                      ? 'border-cyan-300 bg-cyan-50/60 dark:border-cyan-500/30 dark:bg-cyan-500/10'
                      : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <ViolationTypeBadge type={item.violation_type} />
                    <span className="font-mono text-[10px] text-slate-400">#{item.id}</span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Track #{item.tracking_id ?? '—'} · {formatConfidence(item.confidence_score)}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {formatDateTime(item.event_timestamp)}
                  </p>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          {!selected ? (
            <div className="grid h-full min-h-72 place-items-center text-center">
              <div>
                <ClipboardCheck className="mx-auto size-8 text-slate-300 dark:text-slate-600" />
                <p className="mt-3 text-sm font-semibold text-slate-600 dark:text-slate-300">Select a pending violation</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Evidence and the review action will appear here.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <ViolationTypeBadge type={selected.violation_type} />
                <ReviewStatusBadge status={selected.verification_status} />
                <span className="font-mono text-xs text-slate-400">#{selected.id}</span>
              </div>

              {selected.evidence_url ? (
                <img
                  src={mediaUrl(selected.evidence_url, token)}
                  alt={`${violationLabel(selected.violation_type)} evidence`}
                  className="w-full rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-800"
                />
              ) : (
                <div className="grid h-56 place-items-center rounded-2xl bg-slate-100 text-xs text-slate-400 dark:bg-slate-900">
                  No evidence image
                </div>
              )}

              <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <Info label="Confidence">{formatConfidence(selected.confidence_score)}</Info>
                <Info label="Observations">{selected.observation_count}</Info>
                <Info label="Track">#{selected.tracking_id ?? '—'}</Info>
                <Info label="Plate">{selected.registration_number || 'Unrecognized'}</Info>
              </div>

              {canReview ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Decision support only. A comment is required for rejection.
                  </p>
                  <textarea
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    rows={3}
                    placeholder="Add review notes…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs outline-none focus:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/40"
                  />
                  {actionError && (
                    <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                      <AlertCircle className="size-3.5" /> {actionError}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => act('verified')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-4" /> Verify
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => act('rejected')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                    >
                      <XCircle className="size-4" /> Reject
                    </button>
                  </div>
                </div>
              ) : (
                <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                  Your role can view the queue, but only admin or reviewer accounts can change a status.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function Info({ label, children }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="mt-1 text-slate-700 dark:text-slate-200">{children}</div>
    </div>
  )
}
