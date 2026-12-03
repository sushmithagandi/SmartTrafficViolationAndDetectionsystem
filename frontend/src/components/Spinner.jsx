import { Loader2 } from 'lucide-react'

export default function Spinner({
  label = 'Loading',
  className = 'text-slate-500 dark:text-slate-400',
}) {
  return (
    <div className={`flex items-center justify-center gap-2 ${className}`}>
      <Loader2 className="size-5 animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  )
}
