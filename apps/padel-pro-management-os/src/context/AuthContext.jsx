/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authApi } from '../api/client'

const STORAGE_KEY = 'padel-pro-management-os-logged-in'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [isAuthReady, setIsAuthReady] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [user, setUser] = useState(null)

  useEffect(() => {
    let cancelled = false
    authApi
      .me()
      .then((payload) => {
        if (cancelled) return
        if (payload?.user) {
          setIsLoggedIn(true)
          setUser(payload.user)
          try {
            localStorage.setItem(STORAGE_KEY, '1')
            localStorage.setItem(`${STORAGE_KEY}:user`, JSON.stringify(payload.user))
          } catch {
            /* ignore */
          }
        } else {
          setIsLoggedIn(false)
          setUser(null)
          try {
            localStorage.removeItem(STORAGE_KEY)
            localStorage.removeItem(`${STORAGE_KEY}:user`)
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => {
        if (cancelled) return
        setIsLoggedIn(false)
        setUser(null)
        try {
          localStorage.removeItem(STORAGE_KEY)
          localStorage.removeItem(`${STORAGE_KEY}:user`)
        } catch {
          /* ignore */
        }
      })
      .finally(() => {
        if (!cancelled) setIsAuthReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback((nextUser = null) => {
    setIsLoggedIn(true)
    setIsAuthReady(true)
    if (nextUser) setUser(nextUser)
    try {
      localStorage.setItem(STORAGE_KEY, '1')
      if (nextUser) localStorage.setItem(`${STORAGE_KEY}:user`, JSON.stringify(nextUser))
    } catch {
      /* ignore */
    }
  }, [])

  const logout = useCallback(() => {
    setIsLoggedIn(false)
    setUser(null)
    authApi.logout().catch(() => undefined)
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(`${STORAGE_KEY}:user`)
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo(
    () => ({ isLoggedIn, user, login, logout, isAuthReady }),
    [isLoggedIn, user, login, logout, isAuthReady]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
