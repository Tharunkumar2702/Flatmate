import type { CSSProperties } from 'react'
import type { UserProfile } from '../types'
import {
  CLEANLINESS_LABELS,
  DRINKING_LABELS,
  FOOD_LABELS,
  SLEEP_LABELS,
  SMOKING_LABELS,
} from '../types'
import { formatBudget } from '../utils/compatibility'

interface SwipeCardProps {
  profile: UserProfile
  compatibility: number
  exitDirection?: 'like' | 'pass' | null
  feedback?: 'like' | 'pass' | null
  style?: CSSProperties
}

export function SwipeCard({
  profile,
  compatibility,
  exitDirection,
  feedback,
  style,
}: SwipeCardProps) {
  const exitClass =
    exitDirection === 'like'
      ? ' exit-like'
      : exitDirection === 'pass'
        ? ' exit-pass'
        : ''
  const feedbackClass =
    feedback === 'like' ? ' show-like' : feedback === 'pass' ? ' show-pass' : ''

  return (
    <article
      className={`swipe-card${exitClass}${feedbackClass}`}
      style={style}
      aria-label={`${profile.name}, ${profile.age}`}
    >
      <div className="swipe-stamp like">LIKE</div>
      <div className="swipe-stamp pass">PASS</div>
      <div className="card-photo" style={{ background: profile.photoGradient }}>
        <div className="card-photo-initials" aria-hidden>
          {profile.photoInitials}
        </div>
        <div className="compat-badge">{compatibility}% match</div>
        <div>
          <div className="card-name">
            {profile.name}, {profile.age}
          </div>
          <div className="card-meta">{profile.city}</div>
        </div>
      </div>
      <div className="card-body">
        <p className="card-bio">{profile.bio}</p>
        <div className="pref-row">
          <span className="pref-pill">{SLEEP_LABELS[profile.sleepTiming]}</span>
          <span className="pref-pill">{SMOKING_LABELS[profile.smoking]} smoke</span>
          <span className="pref-pill">{DRINKING_LABELS[profile.drinking]}</span>
          <span className="pref-pill">{FOOD_LABELS[profile.foodPreference]}</span>
          <span className="pref-pill">{CLEANLINESS_LABELS[profile.cleanliness]}</span>
          <span className="pref-pill">
            {formatBudget(profile.budgetMin, profile.budgetMax)}
          </span>
        </div>
        <div className="hobby-row">
          {profile.hobbies.slice(0, 5).map((h) => (
            <span key={h} className="hobby-pill">
              {h}
            </span>
          ))}
        </div>
      </div>
    </article>
  )
}
