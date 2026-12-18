import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'

export function Welcome() {
  const { sessionUnlocked, hasAccount, state } = useApp()

  const continueTo = !sessionUnlocked
    ? hasAccount
      ? '/login'
      : '/signup'
    : state.onboardingComplete && state.profile
      ? '/discover'
      : '/onboarding'

  const cta = !sessionUnlocked
    ? hasAccount
      ? 'Unlock this device'
      : 'Create a passphrase'
    : state.onboardingComplete
      ? 'Continue discovering'
      : 'Find my flatmate'

  return (
    <div className="welcome">
      <div className="welcome-bg" aria-hidden />
      <div className="welcome-pattern" aria-hidden />
      <div className="welcome-content">
        <h1 className="brand-mark">
          Flat<span>Match</span>
        </h1>
        <p className="welcome-tagline">
          Swipe into your next home — match with flatmates who share your rhythm,
          not just your zip code.
        </p>
        <div className="welcome-actions">
          <Link to={continueTo} className="btn btn-primary btn-block">
            {cta}
          </Link>
          <p style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
            Local passphrase session · data stays on this device
          </p>
        </div>
      </div>
    </div>
  )
}
