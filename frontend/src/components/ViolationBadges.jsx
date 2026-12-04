const TYPE_STYLES = {
  triple_riding: 'bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300',
  wrong_side: 'bg-rose-50 text-rose-700 ring-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300',
  red_light: 'bg-red-50 text-red-700 ring-red-500/20 dark:bg-red-500/10 dark:text-red-300',
  helmet: 'bg-violet-50 text-violet-700 ring-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300',
  stop_line: 'bg-cyan-50 text-cyan-700 ring-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300',
}

const STATUS_STYLES = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300',
  verified: 'bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300',
  rejected: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300',
}

export const VIOLATION_LABELS = {
  triple_riding: 'Triple riding',
  wrong_side: 'Wrong-side driving',
  red_light: 'Red-light violation',
  helmet: 'Helmet violation',
  stop_line: 'Stop-line violation',
}

export function violationLabel(type) {
  if (!type) return 'Unknown'
  return VIOLATION_LABELS[type] || type.replaceAll('_', ' ')
}

export function ViolationTypeBadge({ type, className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ring-1 ${
        TYPE_STYLES[type] || 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300'
      } ${className}`}
    >
      {violationLabel(type)}
    </span>
  )
}

export function ReviewStatusBadge({ status, className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ring-1 ${
        STATUS_STYLES[status] || STATUS_STYLES.pending
      } ${className}`}
    >
      {status || 'pending'}
    </span>
  )
}

export function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function formatConfidence(value) {
  if (value === null || value === undefined) return '—'
  return `${(Number(value) * 100).toFixed(1)}%`
}
