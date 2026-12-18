import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BottomNav } from '../components/BottomNav'
import { Icon } from '../components/Icon'
import { MatchDetailModal } from '../components/MatchDetailModal'
import { PageHeader } from '../components/PageHeader'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { useApp } from '../context/AppContext'
import { calculateCompatibility } from '../utils/compatibility'
import { useOverlay } from '../utils/overlay'

const DETAILS = 'match:'

export function Matches() {
  const { profile, matchProfiles, incomingLikes, likeBack, passProfile, getConversation } =
    useApp()
  const overlay = useOverlay()
  const [actingId, setActingId] = useState<string | null>(null)

  const selectedId = overlay.current?.startsWith(DETAILS)
    ? overlay.current.slice(DETAILS.length)
    : null
  const selected = selectedId ? (matchProfiles.find((m) => m.id === selectedId) ?? null) : null

  useEffect(() => {
    if (overlay.current !== null && !selected) overlay.dismiss()
  }, [overlay, selected])

  const onLikeBack = async (id: string) => {
    if (actingId) return
    setActingId(id)
    try {
      await likeBack(id)
    } finally {
      setActingId(null)
    }
  }

  return (
    <div className="app-shell">
      <main className="app-main">
        <PageHeader
          title="Matches"
          subtitle={
            matchProfiles.length === 0
              ? 'Mutual likes show up here.'
              : `${matchProfiles.length} flatmate${matchProfiles.length === 1 ? '' : 's'} ready to chat.`
          }
        />

        {!profile ? (
          <div className="empty-state">
            <h2>No profile yet</h2>
            <p>Complete onboarding to start matching.</p>
            <Link to="/onboarding" className="btn btn-primary">
              Get started
            </Link>
          </div>
        ) : (
          <>
            {incomingLikes.length > 0 ? (
              <section className="list-section" aria-labelledby="incoming-likes-heading">
                <h2 id="incoming-likes-heading" className="section-title">
                  Liked you
                </h2>
                <ul className="person-list">
                  {incomingLikes.map((person) => {
                    const compat = calculateCompatibility(profile, person)
                    const busy = actingId === person.id
                    return (
                      <li key={person.id} className="person-row is-static">
                        <ProfileAvatar profile={person} size="md" />
                        <div className="person-main">
                          <h3>
                            {person.name}, {person.age}
                          </h3>
                          <p>
                            {person.city} · {compat}% match
                          </p>
                          <div className="person-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busy}
                              onClick={() => void onLikeBack(person.id)}
                            >
                              <Icon name="heart" size={16} filled strokeWidth={0} />
                              Like back
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => passProfile(person.id)}
                            >
                              Pass
                            </button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ) : null}

            {matchProfiles.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon" aria-hidden="true">
                  <Icon name="heart" size={28} />
                </div>
                <h2>No matches yet</h2>
                <p>
                  Keep swiping. When someone you like likes you back, they&apos;ll land here.
                </p>
                <Link to="/discover" className="btn btn-primary">
                  Go discover
                </Link>
              </div>
            ) : (
              <section className="list-section" aria-label="Your matches">
                {incomingLikes.length > 0 ? <h2 className="section-title">Matches</h2> : null}
                <ul className="person-list">
                  {matchProfiles.map((m) => {
                    const compat = calculateCompatibility(profile, m)
                    const convo = getConversation(m.id)
                    const preview = convo?.lastMessagePreview
                    const unread = convo?.unreadCount ?? 0
                    return (
                      <li key={m.id}>
                        <button
                          type="button"
                          className="person-row"
                          onClick={() => overlay.open(`${DETAILS}${m.id}`)}
                          aria-haspopup="dialog"
                          aria-label={`View ${m.name}, ${m.age}, ${compat}% match${unread > 0 ? `, ${unread} unread` : ''}`}
                        >
                          <ProfileAvatar profile={m} size="md" />
                          <span className="person-main">
                            <span className="person-name">
                              {m.name}, {m.age}
                            </span>
                            <span className="person-sub">{preview ?? m.city}</span>
                          </span>
                          <span className="person-side">
                            <span className="score-pill">{compat}%</span>
                            {unread > 0 ? (
                              <span className="count-badge" aria-hidden="true">
                                {unread > 9 ? '9+' : unread}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
      <BottomNav />

      {profile ? (
        <MatchDetailModal profile={selected} viewer={profile} onClose={overlay.close} />
      ) : null}
    </div>
  )
}
