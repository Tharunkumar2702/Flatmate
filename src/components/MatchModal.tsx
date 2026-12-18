import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import type { UserProfile } from '../types'
import { useDarkSystemBars, useModalLock } from '../utils/overlay'
import { Icon } from './Icon'
import { ProfileAvatar } from './ProfileAvatar'

interface MatchModalProps {
  me: UserProfile
  them: UserProfile
  onClose: () => void
  onViewMatches: () => void
  onSayHi: () => void
  opening: boolean
  error: string | null
}

/** Angle (deg), travel (px), scale, delay (ms) for each heart in the burst. */
const HEARTS: Array<[number, number, number, number]> = [
  [-88, 150, 1, 0],
  [-62, 128, 0.7, 60],
  [-36, 160, 0.9, 30],
  [-12, 120, 0.6, 110],
  [14, 150, 0.85, 20],
  [38, 132, 0.65, 90],
  [62, 160, 1, 50],
  [88, 124, 0.7, 130],
  [116, 146, 0.8, 70],
  [148, 118, 0.6, 150],
  [-116, 140, 0.8, 80],
  [-148, 122, 0.65, 140],
  [180, 136, 0.75, 100],
  [-170, 150, 0.9, 40],
]

export function MatchModal({
  me,
  them,
  onClose,
  onViewMatches,
  onSayHi,
  opening,
  error,
}: MatchModalProps) {
  const titleId = useId()
  const copyId = useId()
  const primaryRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)

  useModalLock(true)
  useDarkSystemBars(true)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return createPortal(
    <div
      className="match-moment"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={copyId}
    >
      <div className="match-stage">
        <div className="match-faces" aria-hidden="true">
          <div className="match-burst">
            {HEARTS.map(([angle, distance, scale, delay]) => (
              <span
                key={`${angle}-${delay}`}
                style={
                  {
                    '--a': `${angle}deg`,
                    '--d': `${distance}px`,
                    '--s': scale,
                    '--t': `${delay}ms`,
                  } as CSSProperties
                }
              >
                <Icon name="heart" size={18} filled strokeWidth={0} />
              </span>
            ))}
          </div>
          <span className="match-face is-me">
            <ProfileAvatar profile={me} size="lg" />
          </span>
          <span className="match-face is-them">
            <ProfileAvatar profile={them} size="lg" />
          </span>
          <span className="match-badge">
            <Icon name="heart" size={20} filled strokeWidth={0} />
          </span>
        </div>
        <h2 id={titleId} className="match-title">
          It&apos;s a match!
        </h2>
        <p id={copyId} className="match-copy">
          You and {them.name} both want to connect. Say hi and start planning the perfect flat.
        </p>
      </div>

      <div className="match-actions">
        {error ? (
          <p className="match-error" role="alert">
            {error}
          </p>
        ) : null}
        <button
          ref={primaryRef}
          type="button"
          className="btn btn-coral btn-block"
          onClick={onSayHi}
          disabled={opening}
        >
          <Icon name="chat" size={20} />
          {opening ? 'Opening chat…' : `Say hi to ${them.name}`}
        </button>
        <button type="button" className="btn btn-on-dark btn-block" onClick={onClose}>
          Keep swiping
        </button>
        <button type="button" className="btn-text-on-dark" onClick={onViewMatches}>
          View matches
        </button>
      </div>
    </div>,
    document.body,
  )
}
