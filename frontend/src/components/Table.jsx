import React from 'react'
import Skeleton from './Skeleton.jsx'

export default function Table({
  columns,
  rows,
  emptyLabel = 'No data',
  loading = false,
  skeletonRows = 6,
  density = 'comfortable',
  variant = 'default',
  showIndex = false,
  indexHeader = '',
}) {
  const pad = density === 'compact' ? 'px-3 py-2' : 'px-4 py-3'
  const headPad = density === 'compact' ? 'px-3 py-2.5' : 'px-4 py-3'
  const cellBorder = variant === 'grid' ? 'border-b border-border/80' : ''
  const cellBorderR = variant === 'grid' ? 'border-r border-border/70' : ''

  const cellWrapClass = (c) =>
    c?.wrap === true ? 'whitespace-normal break-words' : 'whitespace-nowrap'

  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-card">
      <table className={['min-w-full text-sm', variant === 'grid' ? 'border-collapse' : ''].join(' ')}>
        <thead className="bg-surface2 text-fg">
          <tr>
            {showIndex ? (
              <th className={[headPad, 'text-left font-semibold whitespace-nowrap', cellBorder, cellBorderR].join(' ')}>
                {indexHeader}
              </th>
            ) : null}
            {columns.map((c) => (
              <th
                key={c.key}
                className={[headPad, 'text-left font-semibold whitespace-nowrap', cellBorder, cellBorderR].join(' ')}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={variant === 'grid' ? '' : 'divide-y divide-border'}>
          {loading ? (
            Array.from({ length: Math.max(3, skeletonRows) }).map((_, idx) => (
              <tr key={`sk_${idx}`} className="border-b border-border">
                {showIndex ? (
                  <td className={pad}>
                    <Skeleton className="h-3 w-6" />
                  </td>
                ) : null}
                {columns.map((c, j) => (
                  <td key={`${c.key}_${j}`} className={pad}>
                    <Skeleton className={['h-3', j === 0 ? 'w-28' : j === columns.length - 1 ? 'w-16' : 'w-24'].join(' ')} />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length + (showIndex ? 1 : 0)}
                className={[pad, 'text-center text-muted', cellBorder].join(' ')}
              >
                {emptyLabel}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr
                key={row.id ?? idx}
                className={[
                  'transition-colors',
                  idx % 2 === 0 ? 'bg-surface' : 'bg-surface2/35',
                  'hover:bg-primary/10',
                ].join(' ')}
              >
                {showIndex ? (
                  <td className={[pad, 'whitespace-nowrap text-muted', cellBorder, cellBorderR].join(' ')}>
                    {idx + 1}
                  </td>
                ) : null}
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={[pad, cellWrapClass(c), 'text-fg', cellBorder, cellBorderR].join(' ')}
                  >
                    {typeof c.render === 'function' ? c.render(row) : row[c.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
