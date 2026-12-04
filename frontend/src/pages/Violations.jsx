import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Fingerprint,
  RefreshCw,
  Search,
  ShieldQuestion,
  X,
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
import { useAuth } from '../context/AuthContext'
import api, { apiErrorMessage, mediaUrl } from '../services/api'

const PAGE_SIZE = 15
const TYPES = ['triple_riding', 'wrong_side', 'red_light']

export default function Violations() {
  const { token, user } = useAuth()
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [summary, setSummary] = useState(null)
  const [page, setPage] = useState(0)
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [comment, setComment] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [reviewError, setReviewError] = useState('')

  const canReview = user?.role === 'admin' || user?.role === 'reviewer'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/violations', {
        params: {
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
          ...(type ? { violation_type: type } : {}),
          ...(status ? { status } : {}),
          ...(appliedSearch ? { search: appliedSearch } : {}),
        },
      })
      setItems(data.items)
      setTotal(data.total)
      setError('')
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load violations.'))
    } finally {
      setLoading(false)
    }
  }, [page, type, status, appliedSearch])

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await api.get('/violations/summary')
      setSummary(data)
    } catch {
      setSummary(null)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  const openDetail = async (violation) => {
    setDetailLoading(true)
    setReviewError('')
    setComment('')
    try {
      const { data } = await api.get(`/violations/${violation.id}`)
      setSelected(data)
    } catch (err) {
      setReviewError(apiErrorMessage(err, 'Could not load violation detail.'))
      setSelected(violation)
    } finally {
      setDetailLoading(false)
    }
  }

  const submitReview = async (nextStatus) => {
    if (!selected) return
    setReviewing(true)
    setReviewError('')
    try {
      const { data } = await api.patch(`/violations/${selected.id}/review`, {
        status: nextStatus,
        comments: comment.trim() || null,
      })
      setSelected(data)
      setComment('')
      load()
      loadSummary()
    } catch (err) {
      setReviewError(apiErrorMessage(err, 'Could not save the review.'))
    } finally {
      setReviewing(false)
    }
  }

  const submitSearch = (event) => {
    event.preventDefault()
    setPage(0)
    setAppliedSearch(search.trim())
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="animate-fade-up space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-700 ring-1 ring-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
            <ShieldQuestion className="size-3.5" /> Phase 4–5 · verification engine
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight">Potential violations</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Only temporally verified rule hits are stored. Every record stays pending until a
            human reviewer verifies or rejects it — the system never issues a fine.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['Total', summary?.total],
            ['Pending', summary?.pending],
            ['Verified', summary?.verified],
            ['Today', summary?.today],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center dark:border-slate-800 dark:bg-slate-950/40"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {label}
              </p>
              <p className="text-lg font-bold text-slate-900 dark:text-white">
                {value === undefined ? '…' : value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
          <form onSubmit={submitSearch} className="flex flex-1 flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search type, track ID or plate…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-cyan-400 focus:bg-white dark:border-slate-800 dark:bg-slate-950/40 dark:focus:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="size-4 text-slate-400" />
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value)
                setPage(0)
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none transition focus:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <option value="">All violation types</option>
              {TYPES.map((item) => (
                <option key={item} value={item}>
                  {violationLabel(item)}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(0)
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none transition focus:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
            <button
              type="button"
              onClick={() => {
                load()
                loadSummary()
              }}
              title="Reload"
              className="grid size-9 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:text-cyan-600 dark:border-slate-800 dark:text-slate-300"
            >
              <RefreshCw className="size-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="m-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-5 py-3 font-bold">Evidence</th>
                <th className="px-4 py-3 font-bold">Violation</th>
                <th className="px-4 py-3 font-bold">Confidence</th>
                <th className="px-4 py-3 font-bold">Obs.</th>
                <th className="px-4 py-3 font-bold">Vehicle</th>
                <th className="px-4 py-3 font-bold">Source</th>
                <th className="px-4 py-3 font-bold">Event time</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Loading violations…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    No verified violations match this filter. Rules only run on configured cameras
                    and produce records when real detections satisfy them across multiple frames.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 transition hover:bg-slate-50/70 dark:border-slate-800/70 dark:hover:bg-slate-950/30"
                  >
                    <td className="px-5 py-3">
                      {item.evidence_url ? (
                        <img
                          src={mediaUrl(item.evidence_url, token)}
                          alt={`${violationLabel(item.violation_type)} evidence`}
                          loading="eager"
                          className="h-12 w-20 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-800"
                        />
                      ) : (
                        <div className="grid h-12 w-20 place-items-center rounded-lg bg-slate-100 text-[10px] text-slate-400 dark:bg-slate-800">
                          no image
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <ViolationTypeBadge type={item.violation_type} />
                      <span className="mt-1 block font-mono text-[10px] text-slate-400">#{item.id}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatConfidence(item.confidence_score)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {item.observation_count}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {item.tracking_id ? `Track #${item.tracking_id}` : '—'}
                      <span className="block text-[11px] text-slate-400">
                        {item.vehicle_type || ''} · {item.registration_number || 'Unrecognized'}
                      </span>
                    </td>
                    <td className="max-w-[180px] px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="block truncate">{item.video_name || '—'}</span>
                      <span className="block truncate text-[11px] text-slate-400">
                        {item.camera_name || ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTime(item.event_timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <ReviewStatusBadge status={item.verification_status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-cyan-300 hover:text-cyan-600 dark:border-slate-800 dark:text-slate-300"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 p-4 sm:flex-row dark:border-slate-800">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {total === 0
              ? '0 violations'
              : `${page * PAGE_SIZE + 1}–${Math.min(total, (page + 1) * PAGE_SIZE)} of ${total} violations`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-cyan-300 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300"
            >
              <ChevronLeft className="size-3.5" /> Previous
            </button>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {page + 1} / {pageCount}
            </span>
            <button
              type="button"
              disabled={page + 1 >= pageCount}
              onClick={() => setPage((current) => current + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-cyan-300 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300"
            >
              Next <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </section>

      {(selected || detailLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Close detail"
            className="absolute inset-0"
            onClick={() => setSelected(null)}
          />
          <aside className="relative z-10 h-full w-full max-w-xl overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  Violation #{selected?.id ?? '…'}
                </p>
                <h3 className="mt-1 text-lg font-bold">
                  {selected ? violationLabel(selected.violation_type) : 'Loading…'}
                </h3>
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

            {detailLoading ? (
              <p className="mt-10 text-sm text-slate-500">Loading evidence…</p>
            ) : selected ? (
              <div className="mt-5 space-y-5">
                {selected.evidence_url ? (
                  <img
                    src={mediaUrl(selected.evidence_url, token)}
                    alt="Violation evidence frame"
                    className="w-full rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-800"
                  />
                ) : (
                  <div className="grid h-48 place-items-center rounded-2xl bg-slate-100 text-xs text-slate-400 dark:bg-slate-900">
                    No evidence image stored for this event
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <Info label="Status">
                    <ReviewStatusBadge status={selected.verification_status} />
                  </Info>
                  <Info label="Confidence">{formatConfidence(selected.confidence_score)}</Info>
                  <Info label="Observations">{selected.observation_count} verified frames</Info>
                  <Info label="Video time">{selected.video_timestamp || '—'}</Info>
                  <Info label="Event time">{formatDateTime(selected.event_timestamp)}</Info>
                  <Info label="Track">
                    {selected.tracking_id ? `#${selected.tracking_id}` : '—'} ·{' '}
                    {selected.vehicle_type || 'vehicle'}
                  </Info>
                  <Info label="Plate">{selected.registration_number || 'Unrecognized'}</Info>
                  <Info label="Source">{selected.video_name || selected.camera_name || '—'}</Info>
                </div>

                {selected.metadata && (
                  <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                      Temporal evidence
                    </p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                      {Object.entries(selected.metadata)
                        .filter(([key, value]) =>
                          [
                            'rider_count',
                            'support_frames',
                            'signal_state',
                            'red_frames_observed',
                            'permitted_direction',
                            'displacement_px',
                            'event_seconds',
                            'verification',
                          ].includes(key) && value !== null && value !== undefined,
                        )
                        .map(([key, value]) => (
                          <div key={key} className="flex justify-between gap-2">
                            <dt className="text-slate-500 dark:text-slate-400">
                              {key.replaceAll('_', ' ')}
                            </dt>
                            <dd className="font-semibold text-slate-700 dark:text-slate-200">
                              {Array.isArray(value) ? value.join(', ') : String(value)}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  </div>
                )}

                {selected.evidence_sha256 && (
                  <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/60">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                      <Fingerprint className="size-3.5" /> SHA-256 integrity
                    </p>
                    <p className="mt-2 break-all font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {selected.evidence_sha256}
                    </p>
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Review history
                  </p>
                  {selected.reviews?.length ? (
                    <ol className="mt-2 space-y-2">
                      {selected.reviews.map((review) => (
                        <li key={review.id} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900/60">
                          <div className="flex items-center justify-between gap-2">
                            <ReviewStatusBadge status={review.new_status} />
                            <span className="text-[10px] text-slate-400">
                              {formatDateTime(review.reviewed_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                            {review.comments || 'No comment'}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {review.reviewer_name || 'Reviewer'} · {review.reviewer_role || '—'}
                          </p>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      No review recorded yet.
                    </p>
                  )}
                </div>

                {canReview && selected.verification_status === 'pending' && (
                  <div className="space-y-3 rounded-2xl border border-cyan-200 bg-cyan-50/60 p-4 dark:border-cyan-500/20 dark:bg-cyan-500/5">
                    <p className="text-xs font-semibold text-cyan-800 dark:text-cyan-200">
                      Human decision — no automatic fines are issued.
                    </p>
                    <textarea
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                      rows={3}
                      placeholder="Reviewer comment (required to reject)…"
                      className="w-full rounded-xl border border-cyan-200 bg-white p-3 text-xs outline-none focus:border-cyan-400 dark:border-cyan-500/20 dark:bg-slate-950"
                    />
                    {reviewError && (
                      <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                        <AlertCircle className="size-3.5" /> {reviewError}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => submitReview('verified')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="size-4" /> Verify
                      </button>
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => submitReview('rejected')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                      >
                        <XCircle className="size-4" /> Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </aside>
        </div>
      )}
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
