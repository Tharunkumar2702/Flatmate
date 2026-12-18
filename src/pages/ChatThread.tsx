import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { MOCK_PROFILES } from '../data/mockProfiles'
import { MAX_CHAT_MESSAGE_LENGTH } from '../utils/validate'

function formatMessageTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function ChatThread() {
  const { matchId = '' } = useParams()
  const navigate = useNavigate()
  const {
    state,
    getConversation,
    openOrCreateChat,
    sendMessage,
    markChatRead,
    chatReady,
  } = useApp()

  const person = MOCK_PROFILES.find((p) => p.id === matchId) ?? null
  const isMatch = state.matches.includes(matchId)
  const conversation = isMatch ? getConversation(matchId) : null

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!matchId || !isMatch || !chatReady) return
    void openOrCreateChat(matchId)
  }, [matchId, isMatch, chatReady, openOrCreateChat])

  useEffect(() => {
    if (!matchId || !isMatch || !conversation) return
    markChatRead(matchId)
  }, [matchId, isMatch, conversation?.messages.length, markChatRead, conversation])

  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [conversation?.messages.length, conversation?.updatedAt])

  if (!person || !isMatch) {
    return <Navigate to="/matches" replace />
  }

  const onSubmit = async (e?: FormEvent) => {
    e?.preventDefault()
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    setDraft('')
    setSendError(null)
    try {
      await sendMessage(matchId, text)
    } catch (err) {
      setDraft(text)
      setSendError(
        err instanceof Error ? err.message : 'Could not send or save this message.',
      )
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void onSubmit()
    }
  }

  const messages = conversation?.messages ?? []

  return (
    <div className="app-shell chat-shell">
      <header className="chat-header">
        <button
          type="button"
          className="chat-back"
          onClick={() => navigate(-1)}
          aria-label="Back"
        >
          ←
        </button>
        <div
          className="chat-header-avatar"
          style={{ background: person.photoGradient }}
          aria-hidden
        >
          {person.photoInitials}
        </div>
        <div className="chat-header-meta">
          <h1>{person.name}</h1>
          <p className="chat-e2e" title="Messages are encrypted at rest in this browser">
            <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden>
              <path
                fill="currentColor"
                d="M17 8h-1V6a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2zm-7-2a2 2 0 0 1 4 0v2h-4V6zm7 12H7v-8h10v8z"
              />
            </svg>
            Encrypted at rest
          </p>
        </div>
        <Link to="/chats" className="chat-header-link">
          Chats
        </Link>
      </header>

      <div className="chat-messages" ref={listRef}>
        {messages.length === 0 ? (
          <div className="chat-empty-thread">
            <p>
              Say hi to {person.name}. Your messages are encrypted in this
              browser before they are stored locally.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const mine = msg.senderId === 'me'
            return (
              <div
                key={msg.id}
                className={`chat-bubble-row${mine ? ' mine' : ' theirs'}`}
              >
                <div className={`chat-bubble${mine ? ' mine' : ' theirs'}`}>
                  <p>{msg.body}</p>
                  <time dateTime={new Date(msg.createdAt).toISOString()}>
                    {formatMessageTime(msg.createdAt)}
                  </time>
                </div>
              </div>
            )
          })
        )}
      </div>

      {sendError ? (
        <p className="onboarding-hint" role="alert" style={{ margin: '0 16px 8px' }}>
          {sendError}
        </p>
      ) : null}

      <form className="chat-composer" onSubmit={(e) => void onSubmit(e)}>
        <textarea
          ref={inputRef}
          className="chat-input"
          rows={1}
          placeholder={`Message ${person.name}…`}
          value={draft}
          onChange={(e) =>
            setDraft(e.target.value.slice(0, MAX_CHAT_MESSAGE_LENGTH))
          }
          onKeyDown={onKeyDown}
          aria-label="Message"
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          disabled={!chatReady}
        />
        <button
          type="submit"
          className="chat-send"
          disabled={!draft.trim() || sending || !chatReady}
          aria-label="Send"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
            <path
              fill="currentColor"
              d="M3.4 20.6 21 12 3.4 3.4 3 10.5l11 1.5L3 13.5z"
            />
          </svg>
        </button>
      </form>
    </div>
  )
}
