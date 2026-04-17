import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext.jsx'
import Button from '../../components/Button.jsx'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, isAuthenticated, loading, principal, roleToLanding } = useAuth()

  const [role, setRole] = useState('faculty')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [regNo, setRegNo] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const fromPath = useMemo(() => location.state?.from?.pathname, [location.state])

  useEffect(() => {
    if (!loading && isAuthenticated && principal?.role) {
      navigate(roleToLanding(principal.role), { replace: true })
    }
  }, [loading, isAuthenticated, principal, roleToLanding, navigate])

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const { landingPath } = await login({
        role,
        username: username.trim(),
        password,
        reg_no: regNo.trim(),
      })
      navigate(fromPath || landingPath, { replace: true })
    } catch (err) {
      const msg = err?.response?.data?.detail || err?.message || 'Login failed'
      setError(String(msg))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-app auth-pattern">
      <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-7 shadow-sm">
        <div className="text-xl font-semibold text-fg">Sign in</div>
        <div className="mt-1 text-sm text-muted">Choose your role and authenticate.</div>

        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <div>
            <label className="block text-sm font-medium text-fg">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="admin">Admin</option>
              <option value="faculty">Faculty</option>
              <option value="student">Student</option>
            </select>
          </div>

          {role === 'student' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-fg">Register Number</label>
                <input
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder="e.g., 21CSE1234"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-fg">Password / Access Key</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <div className="mt-1 text-xs text-muted">Use the credential provided in Student Auth CSV.</div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-fg">Username</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder={role === 'admin' ? 'admin username' : 'faculty username'}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-fg">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </>
          )}

          {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

          <Button type="submit" loading={submitting} className="w-full py-2.5 font-medium">
            Sign in
          </Button>
        </form>

        <div className="mt-6 text-xs text-muted">
          API base URL: <span className="font-mono">{import.meta.env.VITE_API_BASE_URL || '/api'}</span>
        </div>
      </div>
    </div>
  )
}
