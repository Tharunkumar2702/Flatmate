import { Link } from 'react-router-dom'
import { AdSlot } from '../components/AdSlot'
import { BottomNav } from '../components/BottomNav'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { useApp } from '../context/AppContext'
import { FREE_DAILY_MESSAGE_LIMIT } from '../types'

function formatChatTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export function Chats() {
  const { conversations, matchProfiles, isPremium, messagesRemaining, getMatchProfile } =
    useApp()

  const threads = conversations.filter((c) => matchProfiles.some((m) => m.id === c.matchId))

  return (
    <div className="app-shell">
      <main className="app-main">
        <PageHeader
          title="Chats"
          subtitle={
            threads.length === 0
              ? 'Locally encrypted threads with your matches.'
              : `${threads.length} conversation${threads.length === 1 ? '' : 's'}`
          }
        />

        <div className="plan-strip">
          <p>
            {isPremium
              ? 'Premium · unlimited chat, no ads'
              : `${messagesRemaining ?? 0} of ${FREE_DAILY_MESSAGE_LIMIT} free messages left today`}
          </p>
          <Link to="/premium" className="btn btn-ghost btn-sm">
            <Icon name="crown" size={16} />
            {isPremium ? 'Premium' : 'See Premium'}
          </Link>
        </div>

        {!isPremium ? <AdSlot placement="chats" /> : null}

        {threads.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">
              <Icon name="chat" size={28} />
            </div>
            <h2>No chats yet</h2>
            <p>
              Open a match and tap Say hi to start a conversation encrypted at rest in this
              browser.
            </p>
            <Link to="/matches" className="btn btn-primary">
              View matches
            </Link>
          </div>
        ) : (
          <ul className="person-list">
            {threads.map((thread) => {
              const person = getMatchProfile(thread.matchId)
              if (!person) return null
              return (
                <li key={thread.matchId}>
                  <Link
                    to={`/chat/${thread.matchId}`}
                    className="person-row"
                    aria-label={`Chat with ${person.name}${thread.unreadCount > 0 ? `, ${thread.unreadCount} unread` : ''}`}
                  >
                    <ProfileAvatar profile={person} size="md" />
                    <span className="person-main">
                      <span className="person-top">
                        <span className="person-name">{person.name}</span>
                        <span className="person-time">{formatChatTime(thread.updatedAt)}</span>
                      </span>
                      <span className={`person-sub${thread.unreadCount > 0 ? ' is-unread' : ''}`}>
                        {thread.lastMessagePreview ?? 'Say hi to start chatting'}
                      </span>
                    </span>
                    {thread.unreadCount > 0 ? (
                      <span className="count-badge" aria-hidden="true">
                        {thread.unreadCount > 9 ? '9+' : thread.unreadCount}
                      </span>
                    ) : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </main>
      <BottomNav />
    </div>
  )
}
