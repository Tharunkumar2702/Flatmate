import { Link } from 'react-router-dom'
import { BottomNav } from '../components/BottomNav'
import { useApp } from '../context/AppContext'
import { MOCK_PROFILES } from '../data/mockProfiles'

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
  const { conversations, matchProfiles } = useApp()

  const threads = conversations.filter((c) =>
    matchProfiles.some((m) => m.id === c.matchId),
  )

  return (
    <div className="app-shell">
      <main className="app-main">
        <div className="matches-header">
          <h1>Chats</h1>
          <p>
            {threads.length === 0
              ? 'Locally encrypted threads with your matches.'
              : `${threads.length} conversation${threads.length === 1 ? '' : 's'}`}
          </p>
        </div>

        {threads.length === 0 ? (
          <div className="empty-state">
            <h2>No chats yet</h2>
            <p>
              Open a match and tap Say hi to start a conversation encrypted at
              rest in this browser.
            </p>
            <Link to="/matches" className="btn btn-primary" style={{ marginTop: 16 }}>
              View matches
            </Link>
          </div>
        ) : (
          <div className="match-list">
            {threads.map((thread, i) => {
              const person =
                MOCK_PROFILES.find((p) => p.id === thread.matchId) ?? null
              if (!person) return null
              return (
                <Link
                  key={thread.matchId}
                  to={`/chat/${thread.matchId}`}
                  className="match-item chat-thread-item"
                  style={{ animationDelay: `${i * 0.05}s` }}
                  aria-label={`Chat with ${person.name}`}
                >
                  <div
                    className="match-avatar"
                    style={{ background: person.photoGradient }}
                    aria-hidden
                  >
                    {person.photoInitials}
                  </div>
                  <div className="match-info chat-thread-info">
                    <div className="chat-thread-top">
                      <h3>{person.name}</h3>
                      <span className="chat-thread-time">
                        {formatChatTime(thread.updatedAt)}
                      </span>
                    </div>
                    <p className="chat-thread-preview">
                      {thread.lastMessagePreview ?? 'Say hi to start chatting'}
                    </p>
                  </div>
                  {thread.unreadCount > 0 ? (
                    <span className="chat-unread-badge" aria-label={`${thread.unreadCount} unread`}>
                      {thread.unreadCount > 9 ? '9+' : thread.unreadCount}
                    </span>
                  ) : null}
                </Link>
              )
            })}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  )
}
