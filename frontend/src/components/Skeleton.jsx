import React from 'react'

export default function Skeleton({ className = '' }) {
  return <div className={['animate-pulse rounded-md bg-muted/20', className].join(' ')} />
}

export function SkeletonText({ lines = 1, className = '' }) {
  return (
    <div className={['space-y-2', className].join(' ')}>
      {Array.from({ length: Math.max(1, lines) }).map((_, i) => (
        <Skeleton key={i} className={['h-3', i === lines - 1 ? 'w-4/5' : 'w-full'].join(' ')} />
      ))}
    </div>
  )
}
