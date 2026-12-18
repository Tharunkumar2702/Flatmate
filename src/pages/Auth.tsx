import { useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import {
  MAX_PASSPHRASE_LENGTH,
  MIN_PASSPHRASE_LENGTH,
  passphraseIssue,
} from '../utils/auth'

export function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const {
    sessionUnlocked,
    hasAccount,
    hasExistingVault,
    state,
    signup,
    login,
    resetApp,
  } = useApp()
  const [passphrase, setPassphrase] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isSignup = mode === 'signup'
  const title = isSignup ? 'Create a local passphrase' : 'Unlock FlatMatch'
  const subtitle = isSignup
    ? 'This passphrase stays on this device. It encrypts your local vault and is not sent anywhere.'
    : 'Enter the passphrase for this device. Reloading the page locks chats and profile again.'

  const issue = useMemo(() => passphraseIssue(passphrase), [passphrase])

  if (sessionUnlocked) {
    return (
      <Navigate
        to={state.onboardingComplete && state.profile ? '/discover' : '/onboarding'}
        replace
      />
    )
  }

  if (isSignup && hasAccount) {
    return <Navigate to="/login" replace />
  }
  if (isSignup && hasExistingVault) {
    return (
      <div className="app-shell">
        <main className="app-main no-nav">
          <div className="empty-state">
            <h2>Existing vault found</h2>
            <p>
              This device already has encrypted FlatMatch data. A new passphrase
              cannot open that vault. Unlock with the original passphrase, or
              reset app data.
            </p>
            {hasAccount ? (
              <Link to="/login" className="btn btn-primary" style={{ marginTop: 16 }}>
                Unlock with original passphrase
              </Link>
            ) : null}
            <button
              type="button"
              className="btn btn-ghost"
              style={{ marginTop: 12 }}
              onClick={() => {
                if (
                  window.confirm(
                    'Reset profile, likes, matches, passphrase, and the stored encryption key on this device?',
                  )
                ) {
                  void resetApp()
                }
              }}
            >
              Reset app data
            </button>
          </div>
        </main>
      </div>
    )
  }
  if (!isSignup && !hasAccount) {
    return <Navigate to="/signup" replace />
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)

    if (issue) {
      setError(issue)
      return
    }
    if (isSignup && passphrase !== confirm) {
      setError('Passphrases do not match.')
      return
    }

    setBusy(true)
    try {
      if (isSignup) await signup(passphrase)
      else await login(passphrase)
      setPassphrase('')
      setConfirm('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlock this device.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-shell">
      <main className="app-main no-nav">
        <div className="onboarding-header">
          <p className="step-kicker">Local session</p>
          <h1 className="step-title">{title}</h1>
          <p className="step-sub">{subtitle}</p>
        </div>

        <form onSubmit={(e) => void onSubmit(e)} style={{ marginTop: 24 }}>
          <div className="field">
            <label htmlFor="passphrase">Passphrase</label>
            <input
              id="passphrase"
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={MIN_PASSPHRASE_LENGTH}
              maxLength={MAX_PASSPHRASE_LENGTH}
              aria-required
            />
            <span className="field-help">
              At least {MIN_PASSPHRASE_LENGTH} characters. The vault key is stored only in wrapped form.
            </span>
          </div>

          {isSignup ? (
            <div className="field">
              <label htmlFor="passphrase-confirm">Confirm passphrase</label>
              <input
                id="passphrase-confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                minLength={MIN_PASSPHRASE_LENGTH}
                maxLength={MAX_PASSPHRASE_LENGTH}
                aria-required
              />
            </div>
          ) : null}

          {error ? (
            <p className="onboarding-hint" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={busy}
            style={{ marginTop: 8 }}
          >
            {busy
              ? isSignup
                ? 'Creating…'
                : 'Unlocking…'
              : isSignup
                ? 'Create passphrase'
                : 'Unlock'}
          </button>
        </form>

        <p className="step-sub" style={{ marginTop: 20 }}>
          <Link to="/">Back to welcome</Link>
        </p>
      </main>
    </div>
  )
}
