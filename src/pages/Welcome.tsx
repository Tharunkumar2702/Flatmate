import { Link } from 'react-router-dom'
import { FlatPhoto } from '../components/FlatPhoto'
import { Icon } from '../components/Icon'
import { useApp } from '../context/AppContext'
import { illustrationSrc } from '../utils/avatars'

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
      <div className="welcome-hero" aria-hidden="true">
        <div className="welcome-stack">
          <div className="welcome-card is-back">
            <FlatPhoto photo="scene:balcony" alt="" />
          </div>
          <div className="welcome-card is-mid">
            <FlatPhoto photo="scene:living" alt="" />
          </div>
          <div className="welcome-card is-front">
            <div className="card-portrait welcome-portrait">
              <span className="card-arch">
                <img src={illustrationSrc('female-1')} alt="" draggable={false} />
              </span>
            </div>
            <span className="card-score">
              <strong>92%</strong> match
            </span>
            <div className="welcome-card-info">
              <strong>Shared kitchen hours</strong>
              <span>Early bird · Vegetarian</span>
            </div>
          </div>
          <span className="welcome-like">
            <Icon name="heart" size={26} filled strokeWidth={0} />
          </span>
        </div>
      </div>

      <div className="welcome-content">
        <h1 className="brand-mark">
          Flat<span>Match</span>
        </h1>
        <p className="welcome-tagline">
          Swipe into your next home — match with flatmates who share your rhythm, not just your
          zip code.
        </p>
        <ul className="welcome-points">
          <li>
            <Icon name="sparkle" size={18} />
            Lifestyle-first matching
          </li>
          <li>
            <Icon name="lock" size={18} />
            Private to this device
          </li>
          <li>
            <Icon name="cards" size={18} />
            Swipe, match, chat
          </li>
        </ul>
        <div className="welcome-actions">
          <Link to={continueTo} className="btn btn-primary btn-block btn-lg">
            {cta}
          </Link>
          <p className="welcome-footnote">Local passphrase session · data stays on this device</p>
        </div>
      </div>
    </div>
  )
}
