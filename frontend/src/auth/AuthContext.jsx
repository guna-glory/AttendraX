import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api/axios.js'

const AuthContext = createContext(null)

function roleToLanding(role) {
  if (role === 'admin') return '/admin/dashboard'
  if (role === 'faculty') return '/faculty/dashboard'
  if (role === 'student') return '/student/dashboard'
  return '/login'
}

async function fetchMe() {
  const res = await api.get('/auth/me')
  return res.data
}

export function AuthProvider({ children }) {
  const [principal, setPrincipal] = useState(null)
  const [loading, setLoading] = useState(true)

  const logout = useCallback(() => {
    localStorage.removeItem('access_token')
    setPrincipal(null)
  }, [])

  useEffect(() => {
    const handler = () => logout()
    window.addEventListener('auth:logout', handler)
    return () => window.removeEventListener('auth:logout', handler)
  }, [logout])

  useEffect(() => {
    let cancelled = false
    async function init() {
      const token = localStorage.getItem('access_token')
      if (!token) {
        setLoading(false)
        return
      }

      try {
        const me = await fetchMe()
        if (!cancelled) setPrincipal(me)
      } catch {
        if (!cancelled) logout()
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [logout])

  const login = useCallback(async ({ role, username, password, reg_no }) => {
    let endpoint = null
    let payload = null

    if (role === 'admin') {
      endpoint = '/auth/admin/login'
      payload = { username, password }
    } else if (role === 'faculty') {
      endpoint = '/auth/faculty/login'
      payload = { username, password }
    } else if (role === 'student') {
      endpoint = '/auth/student/login'
      payload = { reg_no, password }
    } else {
      throw new Error('Invalid role')
    }

    const tokenRes = await api.post(endpoint, payload)
    const accessToken = tokenRes?.data?.access_token
    if (!accessToken) throw new Error('No access_token returned')

    localStorage.setItem('access_token', accessToken)
    const me = await fetchMe()
    setPrincipal(me)
    return { principal: me, landingPath: roleToLanding(me?.role) }
  }, [])

  const value = useMemo(
    () => ({
      principal,
      loading,
      isAuthenticated: Boolean(principal),
      role: principal?.role ?? null,
      login,
      logout,
      roleToLanding,
    }),
    [principal, loading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
