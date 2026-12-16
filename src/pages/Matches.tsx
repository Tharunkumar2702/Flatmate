import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BottomNav } from '../components/BottomNav'
import { MatchDetailModal } from '../components/MatchDetailModal'
import { useApp } from '../context/AppContext'
import type { UserProfile } from '../types'
import { calculateCompatibility } from '../utils/compatibility'

export function Matches() {
  const { profile, matchProfiles, getConversation } = useApp()
  const [selected, setSelected] = useState<UserProfile | null>(null)

  const selectedCompat =
    profile && selected ? calculateCompatibility(profile, selected) : 0

  return (
    <div className="app-shell">
      <main className="app-main">
        <div className="matches-header">
          <h1>Matches</h1>
          <p>
            {matchProfiles.length === 0
              ? 'Mutual likes show up here.'
              : `${matchProfiles.length} flatmate${matchProfiles.length === 1 ? '' : 's'} ready to chat.`}
          </p>
        </div>

        {!profile ? (
          <div className="empty-state">
            <h2>No profile yet</h2>
            <p>Complete onboarding to start matching.</p>
            <Link to="/onboarding" className="btn btn-primary" style={{ marginTop: 16 }}>
              Get started
            </Link>
          </div>
        ) : matchProfiles.length === 0 ? (
          <div className="empty-state">
            <h2>No matches yet</h2>
            <p>Keep swiping — when someone you like likes you back, they&apos;ll land here.</p>
            <Link to="/discover" className="btn btn-primary" style={{ marginTop: 16 }}>
              Go discover
            </Link>
          </div>
        ) : (
          <div className="match-list">
            {matchProfiles.map((m, i) => {
              const compat = calculateCompatibility(profile, m)
              const convo = getConversation(m.id)
              const preview = convo?.lastMessagePreview
              return (
                <button
                  key={m.id}
                  type="button"
                  className="match-item"
                  style={{ animationDelay: `${i * 0.05}s` }}
                  onClick={() => setSelected(m)}
                  aria-label={`View ${m.name}, ${m.age}, ${compat}% match`}
                >
                  <div
                    className="match-avatar"
                    style={{ background: m.photoGradient }}
                    aria-hidden
                  >
                    {m.photoInitials}
                  </div>
                  <div className="match-info">
                    <h3>
                      {m.name}, {m.age}
                    </h3>
                    <p>
                      {preview
                        ? preview.length > 48
                          ? `${preview.slice(0, 48)}…`
                          : preview
                        : m.city}
                    </p>
                  </div>
                  <div className="match-compat-col">
                    <div className="match-compat">{compat}%</div>
                    {convo && convo.unreadCount > 0 ? (
                      <span className="chat-unread-badge match-unread">
                        {convo.unreadCount > 9 ? '9+' : convo.unreadCount}
                      </span>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </main>
      <BottomNav />

      {selected && (
        <MatchDetailModal
          profile={selected}
          compatibility={selectedCompat}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}
