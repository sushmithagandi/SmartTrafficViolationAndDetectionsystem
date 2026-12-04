import {
  Activity,
  AlertCircle,
  Car,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Film,
  Gauge,
  Play,
  RefreshCw,
  Trash2,
  UploadCloud,
  Video,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import api, { apiErrorMessage, mediaUrl, websocketUrl } from '../services/api'

const ACTIVE_STATUSES = new Set(['queued', 'processing'])
const FINAL_STATUSES = new Set(['completed', 'failed', 'cancelled'])

/**
 * Never let a late WebSocket/polling frame roll a job backwards: once a job is
 * final it stays final, and active updates must not lose processed frames.
 */
function mergeJob(previous, next) {
  if (!previous || previous.id !== next.id) return next

  const previousFinal = FINAL_STATUSES.has(previous.status)
  const nextFinal = FINAL_STATUSES.has(next.status)
  if (previousFinal && !nextFinal) return previous
  if (!previousFinal && nextFinal) return next
  if ((next.processed_frames ?? 0) < (previous.processed_frames ?? 0)) return previous
  if ((next.progress ?? 0) < (previous.progress ?? 0) && !nextFinal) return previous
  return next
}

const STATUS_STYLES = {
  queued: 'bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300',
  processing: 'bg-cyan-50 text-cyan-700 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300',
  completed:
    'bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300',
  failed: 'bg-rose-50 text-rose-700 ring-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-400/20 dark:bg-slate-800 dark:text-slate-300',
}

const ALLOWED_EXTENSIONS = ['.mp4', '.avi', '.mov', '.mkv', '.webm']
const MAX_UPLOAD_MB = 200

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatNumber(value) {
  if (value === null || value === undefined) return '—'
  return Number(value).toLocaleString()
}

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '—'
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return minutes ? `${minutes}m ${rest}s` : `${rest}s`
}

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ${
        STATUS_STYLES[status] || STATUS_STYLES.cancelled
      }`}
    >
      {status}
    </span>
  )
}

function ProgressBar({ value, status }) {
  const clamped = Math.max(0, Math.min(100, value || 0))
  const colour =
    status === 'failed'
      ? 'bg-rose-500'
      : status === 'completed'
        ? 'bg-emerald-500'
        : 'bg-cyan-500'
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
      <div
        className={`h-full rounded-full transition-all duration-500 ${colour}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}

function Metric({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-1 text-lg font-bold tracking-tight text-slate-900 dark:text-white">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}

export default function LiveMonitoring() {
  const { token, user } = useAuth()
  const canAnalyse = user?.role === 'admin' || user?.role === 'reviewer'
  const isAdmin = user?.role === 'admin'

  const [jobs, setJobs] = useState([])
  const [jobsLoading, setJobsLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [selectedJob, setSelectedJob] = useState(null)
  const [vehicles, setVehicles] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [streamState, setStreamState] = useState('idle')
  const [upload, setUpload] = useState({ busy: false, progress: 0, name: '' })
  const [dragActive, setDragActive] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const fileInput = useRef(null)

  const refreshJobs = useCallback(async () => {
    try {
      const { data } = await api.get('/videos/jobs', { params: { limit: 50 } })
      setJobs(data.items)
      setSelectedJob((current) => {
        if (!current) return current
        const fresh = data.items.find((job) => job.id === current.id)
        return fresh ? mergeJob(current, fresh) : current
      })
      setSelectedId((current) => {
        if (current && data.items.some((job) => job.id === current)) return current
        return data.items[0]?.id ?? null
      })
      setError('')
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load processing jobs.'))
    } finally {
      setJobsLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshJobs()
  }, [refreshJobs])

  // Poll the selected job (works even if WebSocket is blocked by a proxy).
  useEffect(() => {
    if (!selectedId) {
      setSelectedJob(null)
      setVehicles([])
      return undefined
    }

    let cancelled = false
    let timer

    const tick = async () => {
      try {
        const { data } = await api.get(`/videos/jobs/${selectedId}`)
        if (cancelled) return
        setSelectedJob((current) => mergeJob(current, data))
        setJobs((previous) =>
          previous.map((job) => (job.id === data.id ? mergeJob(job, data) : job)),
        )

        if (data.status === 'completed') {
          const response = await api.get('/vehicles', {
            params: { job_id: data.id, limit: 100 },
          })
          if (!cancelled) setVehicles(response.data.items)
        } else if (data.status === 'failed') {
          setVehicles([])
        }

        if (!cancelled && ACTIVE_STATUSES.has(data.status)) {
          timer = setTimeout(tick, 2000)
        }
      } catch (err) {
        if (!cancelled) setError(apiErrorMessage(err, 'Could not refresh the selected job.'))
      }
    }

    setSelectedJob(null)
    setVehicles([])
    tick()

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [selectedId])

  // WebSocket gives sub-second progress updates while the worker is running.
  useEffect(() => {
    if (!selectedId || !token) return undefined

    let socket
    let disposed = false
    try {
      socket = new WebSocket(websocketUrl(`/videos/ws/jobs/${selectedId}`, token))
    } catch {
      setStreamState('polling')
      return undefined
    }

    setStreamState('connecting')
    socket.onopen = () => {
      if (!disposed) setStreamState('live')
    }
    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data)
        if (payload.type === 'job' && payload.job && !disposed) {
          setSelectedJob((current) => mergeJob(current, payload.job))
          setJobs((previous) =>
            previous.map((job) => (job.id === payload.job.id ? mergeJob(job, payload.job) : job)),
          )
        }
      } catch {
        /* Ignore malformed frames. */
      }
    }
    socket.onerror = () => {
      if (!disposed) setStreamState('polling')
    }
    socket.onclose = () => {
      if (!disposed) setStreamState((current) => (current === 'live' ? 'closed' : 'polling'))
    }

    return () => {
      disposed = true
      socket.close()
    }
  }, [selectedId, token])

  const selectJob = (jobId) => {
    setSelectedId(jobId)
    setNotice('')
    setError('')
  }

  const startProcessing = async (jobId) => {
    setBusyAction(`process-${jobId}`)
    setError('')
    setNotice('')
    try {
      await api.post(`/videos/jobs/${jobId}/process`)
      setNotice('Analysis queued. YOLO11 and ByteTrack will report live progress below.')
      await refreshJobs()
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not start processing.'))
    } finally {
      setBusyAction('')
    }
  }

  const deleteJob = async (jobId) => {
    if (!window.confirm('Delete this analysis, its source video and generated evidence?')) return
    setBusyAction(`delete-${jobId}`)
    setError('')
    try {
      await api.delete(`/videos/jobs/${jobId}`)
      setSelectedId(null)
      setNotice('Analysis deleted.')
      await refreshJobs()
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not delete the analysis.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleFile = async (file) => {
    if (!file) return

    const extension = `.${file.name.split('.').pop()?.toLowerCase() || ''}`
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setError(`Unsupported file type ${extension}. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`)
      return
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setError(`File is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is ${MAX_UPLOAD_MB} MB.`)
      return
    }

    setError('')
    setNotice('')
    setUpload({ busy: true, progress: 0, name: file.name })

    const form = new FormData()
    form.append('file', file)

    try {
      const { data } = await api.post('/videos/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 10 * 60 * 1000,
        onUploadProgress: (event) => {
          if (!event.total) return
          setUpload((current) => ({
            ...current,
            progress: Math.round((event.loaded / event.total) * 100),
          }))
        },
      })

      setJobs((previous) => [data, ...previous.filter((job) => job.id !== data.id)])
      setSelectedId(data.id)
      setNotice(`Uploaded ${data.video_name}. Starting YOLO11 + ByteTrack analysis…`)

      if (canAnalyse) {
        await api.post(`/videos/jobs/${data.id}/process`)
        setNotice('Analysis started. Live progress is streamed from the backend worker.')
      }
      await refreshJobs()
    } catch (err) {
      setError(apiErrorMessage(err, 'Upload failed.'))
    } finally {
      setUpload({ busy: false, progress: 0, name: '' })
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const onDrop = (event) => {
    event.preventDefault()
    setDragActive(false)
    if (!canAnalyse) {
      setError('Your role can view analyses but not upload new videos.')
      return
    }
    handleFile(event.dataTransfer.files?.[0])
  }

  const stats = selectedJob?.stats || {}
  const progressValue = selectedJob?.progress ?? 0
  const streamLabel = {
    idle: 'No job selected',
    connecting: 'Connecting…',
    live: 'Live WebSocket',
    polling: 'Polling (WS unavailable)',
    closed: 'Stream finished',
  }[streamState]

  return (
    <div className="animate-fade-up space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 ring-1 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300">
            <Cpu className="size-3.5" /> YOLO11 + ByteTrack
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight">Detection pipeline</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Upload traffic footage to run real detection and persistent tracking. All counts,
            speeds and records below are measured from the processed video — nothing is simulated.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
            {streamState === 'live' ? (
              <Wifi className="size-3.5 text-emerald-500" />
            ) : (
              <WifiOff className="size-3.5 text-slate-400" />
            )}
            {streamLabel}
          </span>
          <button
            type="button"
            onClick={refreshJobs}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-600 transition hover:border-cyan-300 hover:text-cyan-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300"
          >
            <RefreshCw className="size-3.5" /> Refresh
          </button>
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.5fr]">
        <div className="space-y-6">
          {/* Upload */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <UploadCloud className="size-4 text-cyan-500" /> Upload traffic video
            </h3>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              MP4, AVI, MOV, MKV or WEBM · up to {MAX_UPLOAD_MB} MB
            </p>

            <div
              onDragOver={(event) => {
                event.preventDefault()
                setDragActive(true)
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={onDrop}
              className={`mt-4 rounded-2xl border-2 border-dashed p-6 text-center transition ${
                dragActive
                  ? 'border-cyan-400 bg-cyan-50/60 dark:bg-cyan-500/10'
                  : 'border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-950/30'
              }`}
            >
              {upload.busy ? (
                <div className="space-y-2">
                  <p className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Uploading {upload.name}
                  </p>
                  <ProgressBar value={upload.progress} status="processing" />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {upload.progress}% transferred
                  </p>
                </div>
              ) : (
                <>
                  <Film className="mx-auto size-8 text-slate-400" />
                  <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Drop a video here, or choose a file
                  </p>
                  <button
                    type="button"
                    disabled={!canAnalyse}
                    onClick={() => fileInput.current?.click()}
                    className="mt-3 inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <UploadCloud className="size-4" /> Select video
                  </button>
                  {!canAnalyse && (
                    <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
                      Viewers can inspect results but cannot upload or start jobs.
                    </p>
                  )}
                </>
              )}
              <input
                ref={fileInput}
                type="file"
                accept="video/*,.mkv"
                className="hidden"
                onChange={(event) => handleFile(event.target.files?.[0])}
              />
            </div>
          </section>

          {/* Job history */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Clock className="size-4 text-cyan-500" /> Analyses
              </h3>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {jobs.length} total
              </span>
            </div>

            {jobsLoading ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Loading jobs…</p>
            ) : jobs.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No analyses yet. Upload a clip to create the first real detection run.
              </p>
            ) : (
              <ul className="mt-3 max-h-[26rem] space-y-2 overflow-y-auto pr-1">
                {jobs.map((job) => (
                  <li key={job.id}>
                    <button
                      type="button"
                      onClick={() => selectJob(job.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        selectedId === job.id
                          ? 'border-cyan-400 bg-cyan-50/70 ring-1 ring-cyan-400/30 dark:border-cyan-500/50 dark:bg-cyan-500/10'
                          : 'border-slate-200 bg-slate-50/60 hover:border-cyan-300 dark:border-slate-800 dark:bg-slate-950/30 dark:hover:border-cyan-500/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                          {job.video_name}
                        </p>
                        <StatusBadge status={job.status} />
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {job.camera_name || 'No source'} · {formatDate(job.created_at)}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <ProgressBar value={job.progress} status={job.status} />
                        <span className="w-10 shrink-0 text-right text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          {Math.round(job.progress)}%
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Detail */}
        <div className="space-y-6">
          <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-col gap-3 border-b border-slate-200/80 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-sm font-bold">{selectedJob?.video_name || 'No analysis selected'}</h3>
                  {selectedJob && <StatusBadge status={selectedJob.status} />}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedJob
                    ? `${selectedJob.camera_name || 'Source'} · job #${selectedJob.id} · ${formatDate(selectedJob.created_at)}`
                    : 'Select an analysis from the list or upload a new clip.'}
                </p>
              </div>

              {selectedJob && (
                <div className="flex flex-wrap items-center gap-2">
                  {canAnalyse && ['queued', 'failed', 'cancelled'].includes(selectedJob.status) && (
                    <button
                      type="button"
                      disabled={busyAction === `process-${selectedJob.id}`}
                      onClick={() => startProcessing(selectedJob.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-cyan-500 disabled:opacity-50"
                    >
                      <Play className="size-3.5" />
                      {busyAction === `process-${selectedJob.id}` ? 'Starting…' : 'Run analysis'}
                    </button>
                  )}
                  {selectedJob.status === 'completed' && (
                    <a
                      href={mediaUrl(`/videos/jobs/${selectedJob.id}/output`, token)}
                      download={`job-${selectedJob.id}-annotated.${stats.output_format || 'webm'}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                    >
                      <Download className="size-3.5" /> Download output
                    </a>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busyAction === `delete-${selectedJob.id}` || ACTIVE_STATUSES.has(selectedJob.status)}
                      onClick={() => deleteJob(selectedJob.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-600 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="p-5">
              {!selectedJob ? (
                <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 text-center dark:border-slate-700 dark:bg-slate-950/30">
                  <div>
                    <Video className="mx-auto size-10 text-slate-300 dark:text-slate-700" />
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Detection preview appears here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="relative overflow-hidden rounded-2xl bg-slate-950 ring-1 ring-slate-800">
                    {selectedJob.status === 'completed' ? (
                      <video
                        key={`${selectedJob.id}-output`}
                        controls
                        playsInline
                        preload="metadata"
                        className="aspect-video w-full"
                        src={mediaUrl(`/videos/jobs/${selectedJob.id}/output`, token)}
                      />
                    ) : selectedJob.has_source ? (
                      <video
                        key={`${selectedJob.id}-source`}
                        controls
                        playsInline
                        preload="metadata"
                        className="aspect-video w-full opacity-80"
                        src={mediaUrl(`/videos/jobs/${selectedJob.id}/source`, token)}
                      />
                    ) : (
                      <div className="grid aspect-video place-items-center text-xs text-slate-400">
                        Source video unavailable
                      </div>
                    )}

                    {ACTIVE_STATUSES.has(selectedJob.status) && (
                      <div className="absolute inset-x-0 bottom-0 bg-slate-950/85 p-3 backdrop-blur">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200">
                          <span className="inline-flex items-center gap-1.5">
                            <Activity className="size-3.5 animate-pulse text-cyan-400" />
                            {selectedJob.status === 'queued' ? 'Waiting for worker' : 'Detecting + tracking'}
                          </span>
                          <span>
                            {selectedJob.processed_frames}/{selectedJob.total_frames || '?'} frames
                          </span>
                        </div>
                        <div className="mt-2">
                          <ProgressBar value={progressValue} status={selectedJob.status} />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Metric
                      label="Progress"
                      value={`${Math.round(progressValue)}%`}
                      hint={`${formatNumber(selectedJob.processed_frames)} / ${formatNumber(selectedJob.total_frames)} frames`}
                    />
                    <Metric
                      label="Processing FPS"
                      value={stats.processing_fps ? stats.processing_fps.toFixed(2) : '—'}
                      hint={stats.detector?.device ? `${stats.detector.device} inference` : 'Measured on this machine'}
                    />
                    <Metric
                      label="Detections"
                      value={formatNumber(stats.detections)}
                      hint={`${formatNumber(stats.vehicle_detections)} vehicle boxes`}
                    />
                    <Metric
                      label="Unique tracks"
                      value={formatNumber(stats.unique_tracks)}
                      hint={stats.processing_seconds ? `${formatDuration(stats.processing_seconds)} elapsed` : 'ByteTrack IDs'}
                    />
                  </div>

                  {selectedJob.status === 'failed' && selectedJob.error_message && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span className="break-words">{selectedJob.error_message}</span>
                    </div>
                  )}

                  {selectedJob.status === 'completed' && (
                    <div className="grid gap-2 text-[11px] text-slate-600 sm:grid-cols-2 dark:text-slate-300">
                      <p>
                        <span className="font-semibold">Input:</span>{' '}
                        {stats.width}×{stats.height} @ {stats.video_fps} fps
                      </p>
                      <p>
                        <span className="font-semibold">Output:</span> {stats.output_fps} fps annotated{' '}
                        {(stats.output_format || 'webm').toUpperCase()}
                      </p>
                      <p>
                        <span className="font-semibold">Model load:</span> {stats.model_load_seconds}s
                      </p>
                      <p>
                        <span className="font-semibold">Tracked classes:</span>{' '}
                        {Object.entries(stats.class_counts || {})
                          .map(([name, count]) => `${name} ×${count}`)
                          .join(', ') || 'none'}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Tracked vehicles */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Car className="size-4 text-cyan-500" /> Tracked vehicles
              </h3>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {vehicles.length} persisted
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              One record per ByteTrack ID. Registration numbers stay “Unrecognized” until Phase 6 ANPR.
            </p>

            {vehicles.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {selectedJob?.status === 'completed'
                  ? 'This run persisted no vehicle tracks. A synthetic or empty clip can genuinely yield zero detections.'
                  : 'Vehicle tracks appear after analysis completes.'}
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {vehicles.map((vehicle) => (
                  <figure
                    key={vehicle.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    {vehicle.snapshot_url ? (
                      <img
                        src={mediaUrl(vehicle.snapshot_url, token)}
                        alt={`${vehicle.vehicle_type} track ${vehicle.tracking_id}`}
                        loading="eager"
                        decoding="async"
                        className="aspect-video w-full object-cover"
                      />
                    ) : (
                      <div className="grid aspect-video place-items-center text-[10px] text-slate-400">
                        No crop
                      </div>
                    )}
                    <figcaption className="flex items-center justify-between px-2.5 py-2 text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        #{vehicle.tracking_id} · {vehicle.vehicle_type}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{vehicle.registration_number}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <Gauge className="size-3.5" /> Performance varies with CPU/GPU, resolution and clip length.
        Measure on your own hardware before quoting FPS in a report.
      </p>
    </div>
  )
}
