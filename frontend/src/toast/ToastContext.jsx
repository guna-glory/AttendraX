import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react'

const ToastContext = createContext(null)

function normalizeToast(input) {
  const t = typeof input === 'string' ? { message: input } : input
  return {
    id: t.id ?? `${Date.now()}_${Math.random().toString(16).slice(2)}`,
    type: t.type ?? 'info',
    title: t.title ?? null,
    message: t.message ?? '',
    durationMs: typeof t.durationMs === 'number' ? t.durationMs : 3500,
  }
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const push = useCallback(
    (input) => {
      const toast = normalizeToast(input)
      setToasts((prev) => [toast, ...prev].slice(0, 5))

      if (toast.durationMs > 0) {
        const timer = setTimeout(() => dismiss(toast.id), toast.durationMs)
        timers.current.set(toast.id, timer)
      }

      return toast.id
    },
    [dismiss],
  )

  useEffect(() => {
    function onToastEvent(ev) {
      const detail = ev?.detail
      if (!detail) return
      push(detail)
    }

    window.addEventListener('app:toast', onToastEvent)
    return () => window.removeEventListener('app:toast', onToastEvent)
  }, [push])

  const api = useMemo(
    () => ({
      toasts,
      push,
      dismiss,
      success: (message, opts = {}) => push({ type: 'success', message, ...opts }),
      error: (message, opts = {}) => push({ type: 'error', message, ...opts }),
      info: (message, opts = {}) => push({ type: 'info', message, ...opts }),
    }),
    [toasts, push, dismiss],
  )

  return <ToastContext.Provider value={api}>{children}</ToastContext.Provider>
}

export function useToast() {
  const ctx = React.useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}

export function emitToast(toast) {
  window.dispatchEvent(new CustomEvent('app:toast', { detail: toast }))
}
