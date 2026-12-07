import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, api } from './api'

type User = { id: string; email: string; name: string; role: 'CUSTOMER' | 'OPERATOR' | 'ADMIN' }
type Session = { user: User; accessToken: string }
const sessionKey = 'aquayatra.session'

export function hasSession() {
  return Boolean(sessionToken())
}

export function sessionToken() {
  return sessionStorage.getItem(sessionKey)
}

export function Account({ onSessionChange }: { onSessionChange: (active: boolean) => void }) {
  const next = new URLSearchParams(location.search).get('next') ?? ''
  const returnTo = /^\/(?:bookings|wishlist|boats\/[a-z0-9-]+)$/.test(next) ? next : '/bookings'
  const [register, setRegister] = useState(false)
  const [user, setUser] = useState<User>()
  const [checking, setChecking] = useState(hasSession)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = sessionStorage.getItem(sessionKey)
    if (!token) return
    const controller = new AbortController()

    async function loadProfile() {
      try {
        setUser(await api<User>('/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        }))
      } catch (problem) {
        if (controller.signal.aborted) return
        if (problem instanceof ApiError && problem.status === 401) {
          sessionStorage.removeItem(sessionKey)
          onSessionChange(false)
          setError('Your session expired. Sign in to continue.')
        } else {
          setError('Your account is temporarily unavailable. Sign in again or refresh to retry.')
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false)
      }
    }

    void loadProfile()
    return () => controller.abort()
  }, [onSessionChange])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    if (new TextEncoder().encode(password).length > 72) {
      setError('Choose a password that fits within 72 UTF-8 bytes.')
      return
    }
    setPending(true)
    setError('')
    const credentials = { email: form.get('email'), password }
    try {
      const session = await api<Session>(register ? '/auth/register' : '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(register ? { ...credentials, name: form.get('name') } : credentials),
      })
      sessionStorage.setItem(sessionKey, session.accessToken)
      setUser(session.user)
      onSessionChange(true)
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'Could not reach AquaYatra. Try again shortly.')
    } finally {
      setPending(false)
    }
  }

  function signOut() {
    sessionStorage.removeItem(sessionKey)
    setUser(undefined)
    setError('')
    setRegister(false)
    onSessionChange(false)
  }

  return <section className="shell account-section">
    <div className="account-panel">
      <p className="kicker"><span /> AquaYatra account</p>
      <h1>{user ? 'Your account' : register ? 'Create an account' : 'Welcome aboard'}</h1>
      {checking ? <p role="status">Checking your session…</p> : user ? <>
        <p>Signed in as <strong>{user.name}</strong>.</p>
        <p>{user.email}</p>
        <div className="account-actions"><a className="button" href="/dashboard">Open dashboard</a><a className="text-link" href={returnTo}>{returnTo === '/bookings' ? 'Booking history' : returnTo === '/wishlist' ? 'View wishlist' : 'Return to the boat'}</a><button className="text-link" type="button" onClick={signOut}>Sign out</button></div>
      </> : <>
        <p>{register ? 'Create your AquaYatra account to get started.' : 'Sign in to your AquaYatra account.'}</p>
        <form onSubmit={submit} method="post" className="account-form">
          {register && <label>Full name<input name="name" autoComplete="name" required maxLength={100} /></label>}
          <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>Password<input key={String(register)} name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 12 : undefined} maxLength={72} aria-describedby={register ? 'password-hint' : undefined} /></label>
          {register && <p id="password-hint">Use at least 12 characters.</p>}
          {error && <p role="alert" className="account-error">{error}</p>}
          <button className="button" type="submit" disabled={pending}>{pending ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
        </form>
        {!register && <a className="text-link" href="/forgot-password">Forgot password?</a>}
        <button type="button" className="text-link account-switch" disabled={pending} onClick={() => { setRegister(!register); setError('') }}>
          {register ? 'Already registered? Sign in' : 'New to AquaYatra? Create an account'}
        </button>
      </>}
    </div>
  </section>
}
