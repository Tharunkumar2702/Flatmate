import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { Icon } from '../components/Icon'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { useApp } from '../context/AppContext'
import { useSafeBack } from '../utils/overlay'
import { MAX_CHAT_MESSAGE_LENGTH } from '../utils/validate'

const MAX_INPUT_HEIGHT = 132

function formatMessageTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function readOptionalFlag(source: object, key: string): boolean | undefined {
  if (!(key in source)) return undefined
  const value = (source as Record<string, unknown>)[key]
  return typeof value === 'boolean' ? value : undefined
}

function readMessagesRemaining(source: object): number | undefined {
  if (!('messagesRemaining' in source)) return undefined
  const value = (source as Record<string, unknown>).messagesRemaining
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** Calling stays off until context exposes canStartCall. */
function userCanStartCall(app: object): boolean {
  return readOptionalFlag(app, 'canStartCall') === true
}

function fitInput(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, MAX_INPUT_HEIGHT)}px`
}

export function ChatThread() {
  const { matchId = '' } = useParams()
  const navigate = useNavigate()
  const goBack = useSafeBack('/chats')
  const app = useApp()
  const {
    state,
    getConversation,
    openOrCreateChat,
    pullRelayThread,
    sendMessage,
    markChatRead,
    chatReady,
    getMatchProfile,
  } = app

  const person = getMatchProfile(matchId)
  const isMatch = state.matches.includes(matchId)
  const conversation = isMatch ? getConversation(matchId) : null
  const canCall = userCanStartCall(app)
  const messagesRemaining = readMessagesRemaining(app)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!matchId || !isMatch || !chatReady) return
    void openOrCreateChat(matchId).then(() => pullRelayThread(matchId))
  }, [matchId, isMatch, chatReady, openOrCreateChat, pullRelayThread])

  useEffect(() => {
    if (!matchId || !isMatch || !conversation) return
    markChatRead(matchId)
  }, [matchId, isMatch, conversation?.messages.length, markChatRead, conversation])

  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [conversation?.messages.length, conversation?.updatedAt])

  useLayoutEffect(() => {
    fitInput(inputRef.current)
  }, [draft])

  // When the keyboard resizes the window, keep the newest message in view.
  useEffect(() => {
    const el = listRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let nearBottom = true
    const onScroll = () => {
      nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    }
    const observer = new ResizeObserver(() => {
      if (nearBottom) el.scrollTop = el.scrollHeight
    })
    el.addEventListener('scroll', onScroll, { passive: true })
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      observer.disconnect()
    }
  }, [person, isMatch])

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
      setSendError(err instanceof Error ? err.message : 'Could not send or save this message.')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void onSubmit()
    }
  }

  const onCall = () => {
    if (userCanStartCall(app)) {
      navigate(`/call/${matchId}`)
      return
    }
    navigate('/premium')
  }

  const messages = conversation?.messages ?? []

  return (
    <div className="chat-shell">
      <header className="chat-head">
        <BackButton onClick={goBack} label="Back to chats" />
        <ProfileAvatar profile={person} size="sm" />
        <div className="chat-head-meta">
          <h1>{person.name}</h1>
          <p className="chat-e2e" title="Messages are encrypted at rest in this browser">
            <Icon name="lock" size={12} strokeWidth={2.2} />
            Encrypted at rest
          </p>
        </div>
        <button
          type="button"
          className="icon-btn chat-call"
          onClick={onCall}
          aria-label={
            canCall ? `Start in-app call with ${person.name}` : 'In-app calling needs Premium'
          }
        >
          <Icon name="phone" size={20} />
        </button>
      </header>

      <div
        className="chat-messages"
        ref={listRef}
        role="log"
        aria-label={`Messages with ${person.name}`}
      >
        {messages.length === 0 ? (
          <div className="chat-empty-thread">
            <ProfileAvatar profile={person} size="lg" />
            <p>
              Say hi to {person.name}. Your messages are encrypted in this browser before they
              are stored locally.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const mine = msg.senderId === 'me'
            return (
              <div key={msg.id} className={`chat-bubble-row${mine ? ' mine' : ' theirs'}`}>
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

      <div className="chat-dock">
        {sendError ? (
          <p className="form-error" role="alert">
            {sendError}
          </p>
        ) : null}

        {messagesRemaining !== undefined ? (
          <p className="chat-limit">
            {messagesRemaining === 1
              ? '1 free message left today'
              : `${messagesRemaining} free messages left today`}
          </p>
        ) : null}

        <form className="chat-composer" onSubmit={(e) => void onSubmit(e)}>
          <textarea
            ref={inputRef}
            className="chat-input"
            rows={1}
            placeholder={`Message ${person.name}…`}
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHAT_MESSAGE_LENGTH))}
            onKeyDown={onKeyDown}
            aria-label="Message"
            maxLength={MAX_CHAT_MESSAGE_LENGTH}
            enterKeyHint="send"
            disabled={!chatReady}
          />
          <button
            type="submit"
            className="chat-send"
            disabled={!draft.trim() || sending || !chatReady}
            aria-label="Send"
          >
            <Icon name="send" size={20} strokeWidth={2.1} />
          </button>
        </form>
      </div>
    </div>
  )
}
