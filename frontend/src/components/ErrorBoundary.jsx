import React from 'react'
import Button from './Button.jsx'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    // Keep this minimal; no external logging dependencies.
    // eslint-disable-next-line no-console
    console.error('UI ErrorBoundary caught an error:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-app p-6">
          <div className="w-full max-w-lg rounded-xl border border-border bg-surface p-6 shadow-card">
            <div className="text-lg font-semibold text-fg">Something went wrong</div>
            <div className="mt-2 text-sm text-muted">
              The page hit an unexpected error. You can reload safely.
            </div>
            <div className="mt-4 flex items-center gap-2">
              <Button type="button" onClick={() => window.location.reload()}>
                Reload
              </Button>
              <Button type="button" variant="secondary" onClick={() => (window.location.href = '/login')}>
                Go to Login
              </Button>
            </div>
            {this.state.error?.message ? (
              <div className="mt-4 rounded-lg border border-border bg-surface2 px-3 py-2 text-xs text-fg break-words">
                {this.state.error.message}
              </div>
            ) : null}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
