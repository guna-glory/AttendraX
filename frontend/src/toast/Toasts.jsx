import React from 'react'
import { useToast } from './ToastContext.jsx'

function toastClasses(type) {
  if (type === 'success') return 'border-emerald-200 bg-emerald-50 text-emerald-800'
  if (type === 'error') return 'border-red-200 bg-red-50 text-red-800'
  return 'border-border bg-surface text-fg'
}

export default function Toasts() {
  const { toasts, dismiss } = useToast()

  return (
    <div className="fixed top-16 right-4 z-50 w-[92vw] max-w-sm space-y-2">
      {toasts.map((t) => (
        <div key={t.id} className={['rounded-xl border px-4 py-3 shadow-sm', toastClasses(t.type)].join(' ')} role="status">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {t.title ? <div className="text-sm font-semibold truncate">{t.title}</div> : null}
              <div className="text-sm break-words">{t.message}</div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="shrink-0 rounded-lg border border-border bg-surface px-2 py-1 text-xs text-fg hover:bg-surface2"
            >
              Close
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
