import React from 'react'

const toneMap = {
  green:  'bg-gradient-to-br from-emerald-500 to-teal-400',
  purple: 'bg-gradient-to-br from-fuchsia-500 to-violet-600',
  blue:   'bg-gradient-to-br from-blue-500 to-sky-400',
  amber:  'bg-gradient-to-br from-amber-500 to-orange-500',
  red:    'bg-gradient-to-br from-rose-500 to-red-500',
  indigo: 'bg-gradient-to-br from-indigo-500 to-blue-600',
}

/**
 * Card – generic surface card.
 *
 * Props:
 *   tone     – "green" | "purple" | "blue" | "amber" | "red" | "indigo"
 *              → renders a coloured gradient KPI card with wave overlay
 *   title    – header text
 *   right    – right-side header slot (e.g. a badge or select)
 *   noPad    – omit default padding (for full-bleed content)
 *   className – extra classes
 */
export default function Card({ title, children, right, tone, noPad = false, className = '' }) {
  const isToned = Boolean(tone) && toneMap[tone]

  return (
    <div
      className={[
        'rounded-2xl border overflow-hidden',
        isToned
          ? `${toneMap[tone]} border-transparent shadow-card-lg kpi-overlay text-white`
          : 'bg-surface border-border shadow-card text-fg',
        noPad ? '' : 'p-5',
        className,
      ].join(' ')}
    >
      {(title || right) && (
        <div className={['flex items-center justify-between', noPad ? 'px-5 pt-5' : ''].join(' ')}>
          <p className={[
            'text-sm font-semibold',
            isToned ? 'text-white/90' : 'text-fg',
          ].join(' ')}>
            {title}
          </p>
          {right && (
            <div className={isToned ? 'text-white/80' : 'text-muted'}>
              {right}
            </div>
          )}
        </div>
      )}
      <div className={title ? (noPad ? 'px-5 pb-5 mt-3' : 'mt-3') : ''}>
        {children}
      </div>
    </div>
  )
}
