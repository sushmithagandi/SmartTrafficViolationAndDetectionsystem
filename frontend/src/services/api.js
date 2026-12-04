import axios from 'axios'

export const TOKEN_KEY = 'sts_access_token'
export const USER_KEY = 'sts_user'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const url = error.config?.url || ''
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/token')
    const requestToken = (error.config?.headers?.Authorization || '').replace(/^Bearer\s+/i, '')
    const currentToken = localStorage.getItem(TOKEN_KEY)

    // Only end the session for a 401 that belongs to the current auth state.
    // A slow /auth/me for an old token must not log out a user who just signed in.
    const isCurrentSession = requestToken ? requestToken === currentToken : !currentToken
    if (status === 401 && !isAuthAttempt && isCurrentSession) {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
      window.dispatchEvent(new CustomEvent('sts:unauthorized'))
    }
    return Promise.reject(error)
  },
)

/**
 * Build a URL for <img>/<video> tags. Browsers cannot send an Authorization
 * header on media elements, so the backend also accepts ?token=.
 */
export function mediaUrl(path, token) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path

  const base = (api.defaults.baseURL || '/api').replace(/\/$/, '')
  const fullPath = path.startsWith(`${base}/`) || path === base ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`

  if (!token) return fullPath
  return `${fullPath}${fullPath.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`
}

/** WebSocket URL that works both through the Vite proxy and against a direct API URL. */
export function websocketUrl(path, token) {
  const base = (api.defaults.baseURL || '/api').replace(/\/$/, '')
  const secure = window.location.protocol === 'https:'
  let origin = window.location.host

  if (/^https?:\/\//i.test(base)) {
    const parsed = new URL(base)
    origin = parsed.host
  }
  const prefix = /^https?:\/\//i.test(base) ? new URL(base).pathname.replace(/\/$/, '') : base

  return `${secure ? 'wss' : 'ws'}://${origin}${prefix}${path}?token=${encodeURIComponent(token)}`
}

export function apiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const detail = error?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item.msg || 'Invalid value').join(', ')
  }
  if (error?.code === 'ERR_NETWORK') {
    return 'Cannot reach the backend. Make sure FastAPI is running on port 8000.'
  }
  return error?.message || fallback
}

export default api
