import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'

export function Welcome() {
  const { state } = useApp()
  const continueTo = state.onboardingComplete ? '/discover' : '/onboarding'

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
            {state.onboardingComplete ? 'Continue discovering' : 'Find my flatmate'}
          </Link>
          {!state.onboardingComplete && (
            <p style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
              Takes about 2 minutes · preferences stay on your device
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
