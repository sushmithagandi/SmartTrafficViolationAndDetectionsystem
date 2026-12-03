import Logo from './Logo'
import Spinner from './Spinner'

export default function FullScreenLoader() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-6">
        <Logo />
        <Spinner label="Checking your session…" />
      </div>
    </div>
  )
}
