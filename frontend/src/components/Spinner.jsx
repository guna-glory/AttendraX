import React from 'react'

export default function Spinner({ label = 'Loading…', size = 'md' }) {
  const dims = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5'
  return (
    <div className="inline-flex items-center gap-2 text-sm text-muted">
      <div
        className={[
          'animate-spin rounded-full border-2 border-border border-t-fg',
          dims,
        ].join(' ')}
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  )
}
