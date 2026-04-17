import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { getSettings } from '../api/settings.js'
import { useAuth } from '../auth/AuthContext.jsx'

const SettingsContext = createContext(null)

export function SettingsProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setSettings(null)
      setError('')
      setLoading(false)
      setLoaded(false)
      return
    }

    setLoading(true)
    setError('')
    setLoaded(false)
    try {
      const s = await getSettings()
      setSettings(s)
    } catch (e) {
      // If we can't read settings, be conservative and hide visualizations.
      setSettings(null)
      setError(String(e?.response?.data?.detail || e?.message || 'Failed to load settings'))
    } finally {
      setLoading(false)
      setLoaded(true)
    }
  }, [isAuthenticated])

  useEffect(() => {
    refresh()
  }, [refresh])

  // Global visualization flag: hide charts until settings are loaded.
  const showCharts = useMemo(() => {
    if (!isAuthenticated) return true
    if (!loaded) return null
    if (error) return false
    return settings?.show_charts == null ? true : Boolean(settings.show_charts)
  }, [isAuthenticated, loaded, error, settings])

  const value = useMemo(
    () => ({
      settings,
      loading,
      error,
      showCharts,
      refresh,
    }),
    [settings, loading, error, showCharts, refresh],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = React.useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
