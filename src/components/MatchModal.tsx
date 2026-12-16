import type { UserProfile } from '../types'

interface MatchModalProps {
  me: UserProfile
  them: UserProfile
  onClose: () => void
  onViewMatches: () => void
}

export function MatchModal({ me, them, onClose, onViewMatches }: MatchModalProps) {
  return (
    <div className="match-overlay" role="dialog" aria-modal="true" aria-labelledby="match-title">
      <div className="match-modal">
        <div className="match-faces">
          <div
            className="match-face"
            style={{ background: me.photoGradient }}
            aria-hidden
          >
            {me.photoInitials}
          </div>
          <div
            className="match-face"
            style={{ background: them.photoGradient }}
            aria-hidden
          >
            {them.photoInitials}
          </div>
        </div>
        <h2 id="match-title">It&apos;s a match!</h2>
        <p>
          You and {them.name} both want to connect. Say hi and start planning the
          perfect flat.
        </p>
        <div className="welcome-actions">
          <button type="button" className="btn btn-primary btn-block" onClick={onViewMatches}>
            View matches
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
            Keep swiping
          </button>
        </div>
      </div>
    </div>
  )
}
