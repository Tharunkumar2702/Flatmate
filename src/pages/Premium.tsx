import { Link, Navigate } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { BottomNav } from '../components/BottomNav'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { useApp } from '../context/AppContext'
import { FREE_DAILY_MESSAGE_LIMIT } from '../types'
import { useSafeBack } from '../utils/overlay'

const COMPARE_ROWS: Array<{
  label: string
  free: string
  premium: string
}> = [
  {
    label: 'Ads',
    free: 'Sponsored cards in Discover and Chats',
    premium: 'No ads',
  },
  {
    label: 'Chat',
    free: `${FREE_DAILY_MESSAGE_LIMIT} outgoing messages per local day`,
    premium: 'Unlimited messages',
  },
  {
    label: 'Richer chat',
    free: 'Text threads with your matches',
    premium: 'Unlimited richer chat with matches',
  },
  {
    label: 'In-app calling',
    free: 'Calling is blocked',
    premium: 'Call in the app without sharing a mobile number',
  },
]

export function Premium() {
  const { sessionUnlocked, chatReady, state, isPremium, messagesRemaining, upgradeToPremium } =
    useApp()
  const goBack = useSafeBack('/chats')

  if (!sessionUnlocked || !chatReady) {
    return <Navigate to="/login" replace />
  }
  if (!state.onboardingComplete || !state.profile) {
    return <Navigate to="/onboarding" replace />
  }

  return (
    <div className="app-shell">
      <main className="app-main">
        <PageHeader
          title="Premium"
          leading={<BackButton onClick={goBack} />}
          subtitle={
            isPremium
              ? 'This device is on the demo Premium unlock.'
              : 'Compare Free and Premium. This screen is a demo unlock — no payment is collected.'
          }
        />

        <section className="premium-hero" aria-labelledby="premium-hero-title">
          <span className="premium-mark" aria-hidden="true">
            <Icon name="crown" size={28} />
          </span>
          <h2 id="premium-hero-title">FlatMatch Premium</h2>
          <p>Unlimited chat, private in-app calls, and no ads.</p>
        </section>

        <section className="card-section" aria-labelledby="compare-title">
          <h2 id="compare-title">Free vs Premium</h2>
          <ul className="compare-list">
            {COMPARE_ROWS.map((row) => (
              <li key={row.label}>
                <h3>{row.label}</h3>
                <dl className="compare-cells">
                  <div>
                    <dt>Free</dt>
                    <dd>{row.free}</dd>
                  </div>
                  <div className="is-premium">
                    <dt>Premium</dt>
                    <dd>{row.premium}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </section>

        {!isPremium && messagesRemaining !== null ? (
          <p className="info-note">
            {messagesRemaining} of {FREE_DAILY_MESSAGE_LIMIT} free messages left today.
          </p>
        ) : null}

        <section className="card-section">
          <h2>Demo unlock</h2>
          <p className="prose">
            Tapping the button marks this local vault as Premium. No card details, checkout, or
            real payment are requested.
          </p>
          {isPremium ? (
            <p className="premium-active">
              <Icon name="check" size={18} strokeWidth={2.4} />
              Premium is active on this device.
            </p>
          ) : (
            <button
              type="button"
              className="btn btn-coral btn-block"
              onClick={() => upgradeToPremium()}
            >
              <Icon name="crown" size={18} />
              Unlock Premium (demo)
            </button>
          )}
        </section>

        <div className="action-stack">
          <Link to="/chats" className="btn btn-secondary btn-block">
            Back to chats
          </Link>
        </div>
      </main>
      <BottomNav />
    </div>
  )
}
