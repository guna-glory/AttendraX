import React from 'react'
import Spinner from './Spinner.jsx'

export default function Button({
  children,
  variant = 'primary',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  onClick,
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed'
  const styles =
    variant === 'secondary'
      ? 'border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600'
      : variant === 'danger'
        ? 'border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/30'
        : 'bg-blue-600 dark:bg-blue-700 text-white hover:bg-blue-700 dark:hover:bg-blue-600'

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={[base, styles, className].join(' ')}
    >
      {loading ? <Spinner size="sm" label="" /> : null}
      {children}
    </button>
  )
}
