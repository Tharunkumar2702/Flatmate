import { useEffect, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { useApp } from '../context/AppContext'
import { useDarkSystemBars, useSafeBack } from '../utils/overlay'

const RING_MS = 2200

type CallPhase = 'ringing' | 'connected'

function readOptionalFlag(source: object, key: string): boolean | undefined {
  if (!(key in source)) return undefined
  const value = (source as Record<string, unknown>)[key]
  return typeof value === 'boolean' ? value : undefined
}

/** Calling stays off until context exposes canStartCall. */
function userCanStartCall(app: object): boolean {
  return readOptionalFlag(app, 'canStartCall') === true
}

function formatCallDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function Call() {
  const { matchId = '' } = useParams()
  const endCall = useSafeBack(`/chat/${matchId}`)
  const app = useApp()
  const { state, getMatchProfile } = app

  const person = getMatchProfile(matchId)
  const isMatch = state.matches.includes(matchId)
  const canCall = userCanStartCall(app)
  const isPremium = readOptionalFlag(app, 'isPremium')

  const [phase, setPhase] = useState<CallPhase>('ringing')
  const [elapsed, setElapsed] = useState(0)
  const [muted, setMuted] = useState(false)
  const connectedAtRef = useRef<number | null>(null)

  const allowed = Boolean(person && isMatch && canCall)
  useDarkSystemBars(allowed)

  useEffect(() => {
    if (!allowed || phase !== 'ringing') return
    const id = window.setTimeout(() => setPhase('connected'), RING_MS)
    return () => window.clearTimeout(id)
  }, [allowed, phase])

  useEffect(() => {
    if (!allowed || phase !== 'connected') return
    connectedAtRef.current = Date.now()
    const id = window.setInterval(() => {
      const started = connectedAtRef.current
      if (started == null) return
      setElapsed(Math.floor((Date.now() - started) / 1000))
    }, 250)
    return () => window.clearInterval(id)
  }, [allowed, phase])

  if (!person || !isMatch) {
    return <Navigate to="/matches" replace />
  }

  if (!canCall) {
    if (isPremium === true) {
      return <Navigate to={`/chat/${matchId}`} replace />
    }
    return <Navigate to="/premium" replace />
  }

  const statusText =
    phase === 'ringing' ? `Ringing ${person.name}…` : muted ? 'Connected · muted' : 'Connected'

  return (
    <div className={`call-shell is-${phase}`}>
      <div className="call-stage">
        <div className="call-avatar">
          <span className="call-ring" aria-hidden="true" />
          <span className="call-ring is-late" aria-hidden="true" />
          <ProfileAvatar profile={person} size="lg" />
        </div>
        <h1>{person.name}</h1>
        <p className="call-status" aria-live="polite">
          {statusText}
        </p>
        <p className="call-timer" aria-live="off">
          {phase === 'connected' ? formatCallDuration(elapsed) : '00:00'}
        </p>
        <p className="call-note">
          <Icon name="shield" size={16} />
          This is an in-app demo call. The number stays private.
        </p>
      </div>

      <div className="call-actions">
        <button
          type="button"
          className={`call-btn mute${muted ? ' active' : ''}`}
          onClick={() => setMuted((prev) => !prev)}
          aria-pressed={muted}
          aria-label={muted ? 'Unmute' : 'Mute'}
          disabled={phase !== 'connected'}
        >
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            {muted ? (
              <path
                fill="currentColor"
                d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V6c0-1.66-1.34-3-3-3s-3 1.34-3 3v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"
              />
            ) : (
              <path
                fill="currentColor"
                d="M12 14c1.66 0 3-1.34 3-3V6c0-1.66-1.34-3-3-3S9 4.34 9 6v5c0 1.66 1.34 3 3 3zm5-3c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"
              />
            )}
          </svg>
        </button>
        <button type="button" className="call-btn end" onClick={endCall} aria-label="End call">
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 9c-1.6 0-3.1.25-4.5.7v2.2c0 .55-.45 1-1 1-.3 0-.58-.13-.76-.35C4.4 11.3 3.1 10.4 2.2 10a1 1 0 0 1 .4-1.9C5.3 6.7 8.5 6 12 6s6.7.7 9.4 2.1a1 1 0 0 1 .4 1.9c-.9.4-2.2 1.3-3.54 2.55-.18.22-.46.35-.76.35-.55 0-1-.45-1-1V9.7C15.1 9.25 13.6 9 12 9z"
            />
          </svg>
        </button>
      </div>
    </div>
  )
}
