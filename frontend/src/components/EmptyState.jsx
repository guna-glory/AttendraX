import React from 'react'

export default function EmptyState({
  title = 'Nothing here yet',
  description = 'No data to display.',
  action = null,
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-6 text-center text-fg shadow-card">
      <div className="text-sm font-semibold text-fg">{title}</div>
      <div className="mt-1 text-sm text-muted">{description}</div>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}
