import { useEffect, useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import type { UserProfile } from '../types'
import {
  CLEANLINESS_LABELS,
  DRINKING_LABELS,
  FOOD_LABELS,
  GUESTS_LABELS,
  LOOKING_FOR_LABELS,
  SLEEP_LABELS,
  SMOKING_LABELS,
} from '../types'
import { formatBudget } from '../utils/compatibility'

interface MatchDetailModalProps {
  profile: UserProfile
  compatibility: number
  onClose: () => void
}

export function MatchDetailModal({
  profile,
  compatibility,
  onClose,
}: MatchDetailModalProps) {
  const titleId = useId()
  const navigate = useNavigate()
  const { openOrCreateChat } = useApp()
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const sayHi = async () => {
    if (opening) return
    setOpening(true)
    setOpenError(null)
    try {
      await openOrCreateChat(profile.id)
      onClose()
      navigate(`/chat/${profile.id}`)
    } catch (err) {
      setOpening(false)
      setOpenError(
        err instanceof Error ? err.message : 'Could not open this chat.',
      )
    }
  }

  return (
    <div
      className="match-detail-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className="match-detail-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="match-detail-top">
          <button
            type="button"
            className="match-detail-back"
            onClick={onClose}
            aria-label="Back to matches"
          >
            ← Back
          </button>
          <span className="match-detail-compat">{compatibility}% match</span>
        </div>

        <div className="match-detail-hero">
          <div
            className="match-detail-avatar"
            style={{ background: profile.photoGradient }}
            aria-hidden
          >
            {profile.photoInitials}
          </div>
          <h2 id={titleId}>
            {profile.name}, {profile.age}
          </h2>
          <p>{profile.city}</p>
        </div>

        <section className="profile-section">
          <h3>About</h3>
          <p className="match-detail-bio">{profile.bio}</p>
        </section>

        <section className="profile-section">
          <h3>Lifestyle</h3>
          <div className="pref-row">
            <span className="pref-pill">{SLEEP_LABELS[profile.sleepTiming]}</span>
            <span className="pref-pill">
              Smoke: {SMOKING_LABELS[profile.smoking]}
            </span>
            <span className="pref-pill">{DRINKING_LABELS[profile.drinking]}</span>
            <span className="pref-pill">{FOOD_LABELS[profile.foodPreference]}</span>
            <span className="pref-pill">
              {CLEANLINESS_LABELS[profile.cleanliness]}
            </span>
            <span className="pref-pill">{GUESTS_LABELS[profile.guestsComfort]}</span>
          </div>
        </section>

        <section className="profile-section">
          <h3>Looking for</h3>
          <div className="pref-row">
            <span className="pref-pill">
              {LOOKING_FOR_LABELS[profile.lookingFor]}
            </span>
            <span className="pref-pill">
              {formatBudget(profile.budgetMin, profile.budgetMax)} / mo
            </span>
          </div>
        </section>

        <section className="profile-section">
          <h3>Hobbies</h3>
          <div className="hobby-row">
            {profile.hobbies.map((h) => (
              <span key={h} className="hobby-pill">
                {h}
              </span>
            ))}
          </div>
        </section>

        <div className="match-detail-actions">
          {openError ? (
            <p className="onboarding-hint" role="alert">
              {openError}
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void sayHi()}
            disabled={opening}
          >
            {opening ? 'Opening chat…' : 'Say hi'}
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
            Back to matches
          </button>
        </div>
      </div>
    </div>
  )
}
