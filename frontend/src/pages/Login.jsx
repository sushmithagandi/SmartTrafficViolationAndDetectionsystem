import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ScanLine,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import Spinner from '../components/Spinner'
import ThemeToggle from '../components/ThemeToggle'
import { useAuth } from '../context/AuthContext'
import { apiErrorMessage } from '../services/api'

const FEATURES = [
  'YOLO11 vehicle detection with ByteTrack identity tracking',
  'Multi-frame temporal verification to suppress false positives',
  'Indian number plate recognition with OCR confidence',
  'SHA-256 evidence integrity and human review workflow',
]

export default function Login() {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from || '/'

  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Wait for the stored session check to finish before redirecting, otherwise a
  // stale cached user can bounce the user away from the form mid-validation.
  if (user && !loading) return <Navigate to={from} replace />

  const isRegister = mode === 'register'

  const change = (event) => {
    setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }))
  }

  const switchMode = () => {
    setMode((value) => (value === 'login' ? 'register' : 'login'))
    setError('')
    setSuccess('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (isRegister && form.password !== form.confirm) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      if (isRegister) {
        await register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: 'viewer',
        })
        setSuccess('Administrator created. Signing you in…')
      }
      await login(form.email.trim(), form.password)
      navigate(from, { replace: true })
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'Unable to sign in.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-screen bg-slate-100 dark:bg-slate-950">
      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>

      <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
        {/* Brand / research panel */}
        <section className="relative hidden overflow-hidden bg-slate-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
          <div className="absolute inset-0 grid-pattern opacity-60" />
          <div className="absolute -left-24 top-24 size-96 rounded-full bg-cyan-500/20 blur-3xl" />
          <div className="absolute -bottom-32 right-0 size-96 rounded-full bg-blue-700/25 blur-3xl" />

          <div className="relative">
            <Logo />
            <div className="mt-16 max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
                <ScanLine className="size-3.5" /> AI Traffic Surveillance
              </span>
              <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                Detect the violation.
                <br />
                <span className="bg-gradient-to-r from-cyan-300 to-sky-500 bg-clip-text text-transparent">
                  Verify it across frames.
                </span>
              </h1>
              <p className="mt-5 max-w-lg text-sm leading-relaxed text-slate-300">
                A B.Tech AIML decision-support platform that combines deep learning,
                multi-object tracking, ANPR and temporal evidence verification for
                smarter traffic monitoring.
              </p>
            </div>

            <ul className="mt-10 space-y-3">
              {FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-3 text-sm text-slate-300">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-cyan-400" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-12 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
            <ShieldCheck className="size-5 shrink-0 text-emerald-400" />
            <p className="text-xs leading-relaxed text-slate-300">
              Every detection is a <strong className="text-white">potential violation</strong>.
              The system never issues fines automatically and preserves a human review trail.
            </p>
          </div>
        </section>

        {/* Auth form */}
        <section className="flex items-center justify-center p-5 sm:p-10">
          <div className="w-full max-w-md animate-fade-up">
            <div className="mb-8 flex justify-center lg:hidden">
              <Logo />
            </div>

            <div className="rounded-3xl border border-slate-200/80 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-8 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/30">
              <div className="mb-6">
                <h2 className="text-2xl font-bold tracking-tight">
                  {isRegister ? 'Create administrator' : 'Welcome back'}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {isRegister
                    ? 'The first account bootstraps the system with admin access.'
                    : 'Sign in to the traffic intelligence console.'}
                </p>
              </div>

              <form onSubmit={submit} className="space-y-4">
                {isRegister && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Full name
                    </span>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        name="name"
                        value={form.name}
                        onChange={change}
                        required
                        minLength={2}
                        placeholder="Your name"
                        autoComplete="name"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950/60 dark:focus:bg-slate-950"
                      />
                    </div>
                  </label>
                )}

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Email address
                  </span>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={change}
                      required
                      placeholder="admin@example.com"
                      autoComplete="email"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950/60 dark:focus:bg-slate-950"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Password
                  </span>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={change}
                      required
                      minLength={8}
                      maxLength={72}
                      placeholder="At least 8 characters"
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950/60 dark:focus:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </label>

                {isRegister && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Confirm password
                    </span>
                    <div className="relative">
                      <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                      <input
                        name="confirm"
                        type={showPassword ? 'text' : 'password'}
                        value={form.confirm}
                        onChange={change}
                        required
                        minLength={8}
                        maxLength={72}
                        placeholder="Repeat password"
                        autoComplete="new-password"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10 dark:border-slate-700 dark:bg-slate-950/60 dark:focus:bg-slate-950"
                      />
                    </div>
                  </label>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
                  >
                    {error}
                  </div>
                )}
                {success && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {success}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-600/20 transition hover:from-cyan-400 hover:to-blue-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <Spinner label={isRegister ? 'Creating account…' : 'Signing in…'} className="text-white" />
                  ) : (
                    <>
                      {isRegister ? 'Create administrator' : 'Sign in'}
                      <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 border-t border-slate-200 pt-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {isRegister ? 'Already have an account?' : 'First time setting up the project?'}{' '}
                <button
                  type="button"
                  onClick={switchMode}
                  className="font-semibold text-cyan-600 hover:text-cyan-500 dark:text-cyan-400"
                >
                  {isRegister ? 'Sign in' : 'Create the first administrator'}
                </button>
              </div>
            </div>

            <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500 dark:text-slate-500">
              Authorized access only. Activity is subject to audit logging.
              <br />
              Academic prototype — not a legal enforcement system.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
