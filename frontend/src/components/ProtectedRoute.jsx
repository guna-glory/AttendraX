import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import Spinner from './Spinner.jsx'

export default function ProtectedRoute({ allow, children }) {
  const { loading, isAuthenticated, role, roleToLanding } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
          <div className="rounded-lg border border-border bg-surface px-4 py-3 shadow-card">
          <Spinner label="Checking session…" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (Array.isArray(allow) && allow.length > 0 && !allow.includes(role)) {
    return <Navigate to={roleToLanding(role)} replace state={{ from: location }} />
  }

  return children
}
