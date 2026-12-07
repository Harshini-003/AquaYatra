import { useState, type FormEvent } from 'react'
import { ApiError, apiUrl } from './api'

export function PasswordRecovery({ reset }: { reset: boolean }) {
  const [token] = useState(() => reset ? new URLSearchParams(location.hash.slice(1)).get('token') : null)
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      const response = await fetch(apiUrl(reset ? '/auth/password/reset' : '/auth/password/forgot'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reset ? { token, password: form.get('password') } : { email: form.get('email') }),
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => null)
        throw new ApiError(response.status, problem?.message ?? 'Unable to complete your request.')
      }
      if (reset) history.replaceState(null, '', location.pathname)
      setDone(true)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Unable to connect. Try again shortly.')
    } finally {
      setPending(false)
    }
  }

  return <section className="shell account-section"><div className="account-panel">
    <h1>{reset ? 'Reset your password' : 'Forgot your password?'}</h1>
    {done ? <p role="status">{reset ? 'Password changed. Sign in with your new password.' : 'If this account can receive recovery email, a reset link will be sent.'}</p>
      : reset && !token ? <p role="alert">Open the reset link from your email.</p>
      : <form method="post" className="account-form" onSubmit={submit}>
        {reset ? <label>New password<input type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={72} /></label>
          : <label>Email<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>}
        {error && <p role="alert" className="account-error">{error}</p>}
        <button type="submit" className="button" disabled={pending}>{reset ? 'Change password' : 'Request reset link'}</button>
      </form>}
    <a className="text-link" href="/account">Back to sign in</a>
  </div></section>
}
