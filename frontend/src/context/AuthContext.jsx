import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api, { TOKEN_KEY, USER_KEY } from '../services/api'

const AuthContext = createContext(null)

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState(readStoredUser)
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)))

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken(null)
    setUser(null)
  }, [])

  const persistSession = useCallback((accessToken, nextUser) => {
    localStorage.setItem(TOKEN_KEY, accessToken)
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser))
    setToken(accessToken)
    setUser(nextUser)
  }, [])

  // Validate a stored token on first load instead of trusting cached user data.
  useEffect(() => {
    let cancelled = false
    if (!token) {
      setLoading(false)
      return
    }
    // Remember exactly which token is being checked. A login can replace the
    // stored token while this request is in flight; the late 401 from the old
    // token must not clear the freshly created session.
    const tokenBeingValidated = token
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (!cancelled && localStorage.getItem(TOKEN_KEY) === tokenBeingValidated) {
          setUser(data)
          localStorage.setItem(USER_KEY, JSON.stringify(data))
        }
      })
      .catch(() => {
        if (!cancelled && localStorage.getItem(TOKEN_KEY) === tokenBeingValidated) {
          clearSession()
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // Intentionally runs only for the initial token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onUnauthorized = () => clearSession()
    window.addEventListener('sts:unauthorized', onUnauthorized)
    return () => window.removeEventListener('sts:unauthorized', onUnauthorized)
  }, [clearSession])

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password })
      persistSession(data.access_token, data.user)
      return data.user
    },
    [persistSession],
  )

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload)
    return data
  }, [])

  const logout = useCallback(() => {
    clearSession()
  }, [clearSession])

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
    }),
    [user, token, loading, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
