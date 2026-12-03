import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../services/api'

export default function useBackendHealth(pollMs = 30_000) {
  const [state, setState] = useState({
    loading: true,
    data: null,
    error: null,
    lastChecked: null,
  })
  const mounted = useRef(true)

  const check = useCallback(async () => {
    try {
      const { data } = await api.get('/health', { timeout: 10_000 })
      if (mounted.current) {
        setState({ loading: false, data, error: null, lastChecked: new Date() })
      }
    } catch (error) {
      if (mounted.current) {
        setState((prev) => ({
          loading: false,
          data: null,
          error,
          lastChecked: prev.lastChecked,
        }))
      }
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    check()
    const timer = setInterval(check, pollMs)
    return () => {
      mounted.current = false
      clearInterval(timer)
    }
  }, [check, pollMs])

  return { ...state, refresh: check }
}
