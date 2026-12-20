import { useState } from 'react'
import Brand from './Brand'
import { request } from './api'

export default function Auth({ onLogin, notice }) {
  const [register, setRegister] = useState(false)
  const [error, setError] = useState(notice)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  function changePage() {
    setRegister(!register)
    setError('')
    setMessage('')
  }

  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setMessage('')
    if (register && !fields.name.trim()) return setError('Enter your name.')
    if (register && [...fields.password].length < 8) return setError('Use at least 8 characters.')
    if (!fields.password.trim() || new TextEncoder().encode(fields.password).length > 72) {
      return setError('Enter a nonblank password of up to 72 bytes.')
    }

    setBusy(true)
    try {
      if (register) {
        await request('auth/register', 'POST', fields)
        setRegister(false)
        setMessage('Account created. Log in to get started.')
      } else {
        onLogin(await request('auth/login', 'POST', fields))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const action = register ? 'Register' : 'Log in'
  return (
    <main className="auth">
      <section className="landscape">
        <Brand />
        <div className="intro">
          <h1>Every application.<br />One clear view.</h1>
          <p>Track your applications, interviews and deadlines from the first step to the final offer.</p>
        </div>
      </section>
      <section className="entry">
        <div className="panel">
          <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
          <p>{register ? 'Get started with PlaceTrack.' : 'Log in to your PlaceTrack account.'}</p>
          <form key={action} onSubmit={submit}>
            {register && <label>Full name
              <input name="name" autoComplete="name" placeholder="Your full name" maxLength={100} required />
            </label>}
            <label>Email address
              <input name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} required />
            </label>
            <label>Password
              <input name="password" type="password" required
                autoComplete={register ? 'new-password' : 'current-password'}
                placeholder={register ? 'At least 8 characters' : 'Enter your password'} />
            </label>
            {error && <div className="error" role="alert">{error}</div>}
            {message && <div className="success" role="status">{message}</div>}
            <button className="primary" disabled={busy}>
              {busy ? 'Please wait…' : action}
              <span aria-hidden="true">→</span>
            </button>
          </form>
          <p className="switch">
            {register ? 'Already have an account? ' : 'New to PlaceTrack? '}
            <button className="link" onClick={changePage} disabled={busy}>
              {register ? 'Log in' : 'Create an account'}
            </button>
          </p>
        </div>
      </section>
    </main>
  )
}
