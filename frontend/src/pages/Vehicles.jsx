import {
  AlertCircle,
  Car,
  ChevronLeft,
  ChevronRight,
  Filter,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import api, { apiErrorMessage, mediaUrl } from '../services/api'

const PAGE_SIZE = 20

const TYPE_STYLES = {
  car: 'bg-cyan-50 text-cyan-700 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300',
  truck: 'bg-violet-50 text-violet-700 ring-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300',
  bus: 'bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300',
  motorcycle: 'bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300',
  bicycle: 'bg-teal-50 text-teal-700 ring-teal-500/20 dark:bg-teal-500/10 dark:text-teal-300',
}

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Vehicles() {
  const { token } = useAuth()
  const [vehicles, setVehicles] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [type, setType] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [types, setTypes] = useState([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/vehicles', {
        params: {
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
          ...(appliedSearch ? { search: appliedSearch } : {}),
          ...(type ? { vehicle_type: type } : {}),
        },
      })
      setVehicles(data.items)
      setTotal(data.total)
      setError('')
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load vehicle records.'))
    } finally {
      setLoading(false)
    }
  }, [page, appliedSearch, type])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api
      .get('/videos/stats')
      .then(({ data }) => setTypes(data.vehicle_types || []))
      .catch(() => setTypes([]))
  }, [])

  const submitSearch = (event) => {
    event.preventDefault()
    setPage(0)
    setAppliedSearch(search.trim())
  }

  const changeType = (value) => {
    setType(value)
    setPage(0)
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="animate-fade-up space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 ring-1 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Car className="size-3.5" /> Phase 2 records
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight">Tracked vehicles</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Every row is a ByteTrack identity persisted from a completed analysis. Plates remain
            “Unrecognized” until the ANPR phase; nothing here is fabricated.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(types.length ? types : [{ vehicle_type: 'car', count: 0 }]).slice(0, 5).map((item) => (
            <span
              key={item.vehicle_type}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold uppercase ring-1 ${
                TYPE_STYLES[item.vehicle_type] || TYPE_STYLES.car
              }`}
            >
              {item.vehicle_type} · {item.count}
            </span>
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
                placeholder="Search track ID, type or plate…"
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

          <div className="flex items-center gap-2">
            <Filter className="size-4 text-slate-400" />
            <select
              value={type}
              onChange={(event) => changeType(event.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none transition focus:border-cyan-400 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <option value="">All vehicle types</option>
              {(types.length ? types : [{ vehicle_type: 'car' }]).map((item) => (
                <option key={item.vehicle_type} value={item.vehicle_type}>
                  {item.vehicle_type}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={load}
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
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-5 py-3 font-bold">Preview</th>
                <th className="px-4 py-3 font-bold">Track</th>
                <th className="px-4 py-3 font-bold">Type</th>
                <th className="px-4 py-3 font-bold">Registration</th>
                <th className="px-4 py-3 font-bold">Analysis</th>
                <th className="px-4 py-3 font-bold">Source</th>
                <th className="px-4 py-3 font-bold">First seen</th>
                <th className="px-4 py-3 font-bold">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Loading vehicle records…
                  </td>
                </tr>
              ) : vehicles.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No vehicle records match this filter. Run an analysis on the Live Monitoring
                    page to generate real tracks.
                  </td>
                </tr>
              ) : (
                vehicles.map((vehicle) => (
                  <tr
                    key={vehicle.id}
                    className="border-b border-slate-100 transition hover:bg-slate-50/70 dark:border-slate-800/70 dark:hover:bg-slate-950/30"
                  >
                    <td className="px-5 py-3">
                      {vehicle.snapshot_url ? (
                        <img
                          src={mediaUrl(vehicle.snapshot_url, token)}
                          alt={`Track ${vehicle.tracking_id}`}
                          loading="eager"
                          decoding="async"
                          className="h-12 w-20 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-800"
                        />
                      ) : (
                        <div className="grid h-12 w-20 place-items-center rounded-lg bg-slate-100 text-[10px] text-slate-400 dark:bg-slate-800">
                          no crop
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                      #{vehicle.tracking_id}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${
                          TYPE_STYLES[vehicle.vehicle_type] || TYPE_STYLES.car
                        }`}
                      >
                        <Truck className="size-3" /> {vehicle.vehicle_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {vehicle.registration_number}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {vehicle.job_id ? `Job #${vehicle.job_id}` : '—'}
                      <span className="block max-w-[180px] truncate text-[11px] text-slate-400">
                        {vehicle.video_name || ''}
                      </span>
                    </td>
                    <td className="max-w-[160px] truncate px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {vehicle.camera_name || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(vehicle.first_detected_at)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(vehicle.last_detected_at)}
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
              ? '0 records'
              : `${page * PAGE_SIZE + 1}–${Math.min(total, (page + 1) * PAGE_SIZE)} of ${total} records`}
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
    </div>
  )
}
