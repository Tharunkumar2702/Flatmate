import { useState } from 'react'
import { FlatPhoto } from './FlatPhoto'
import { Icon } from './Icon'
import { ProfileAvatar } from './ProfileAvatar'
import type { UserProfile } from '../types'
import { avatarImageSrc } from '../utils/avatars'
import {
  asCount,
  asText,
  cardFacts,
  flatPhotoList,
  scoreOf,
} from '../utils/profileView'
import { sanitizePhotoDataUrl, sanitizePhotoGradient } from '../utils/validate'

interface SwipeCardProps {
  profile: UserProfile
  compatibility: number
  onOpenDetails?: () => void
}

function Portrait({ profile }: { profile: UserProfile }) {
  const photo = sanitizePhotoDataUrl(profile.photoDataUrl)
  if (photo) {
    return <img className="card-photo" src={photo} alt="" draggable={false} />
  }
  return (
    <div className="card-portrait" style={{ background: sanitizePhotoGradient(profile.photoGradient) }}>
      <span className="card-arch">
        <img src={avatarImageSrc(profile.avatarId)} alt="" draggable={false} />
      </span>
    </div>
  )
}

export function SwipeCard({ profile, compatibility, onOpenDetails }: SwipeCardProps) {
  const [photoIndex, setPhotoIndex] = useState(0)
  const name = asText(profile.name, 'Flatmate')
  const age = asCount(profile.age)
  const city = asText(profile.city, 'Nearby')
  const bio = asText(profile.bio)
  const photos = flatPhotoList(profile.flatPhotos)
  const facts = cardFacts(profile)
  const score = scoreOf(compatibility)
  const hasFlat = photos.length > 0
  const current = Math.min(photoIndex, Math.max(0, photos.length - 1))

  return (
    <article
      className={`swipe-card ${hasFlat ? 'is-flat' : 'is-person'}`}
      aria-label={`${name}${age != null ? `, ${age}` : ''}, ${city}, ${score}% match`}
    >
      <div className="card-media">
        {hasFlat ? (
          <FlatPhoto
            photo={photos[current]}
            alt={`${name}'s flat, photo ${current + 1} of ${photos.length}`}
          />
        ) : (
          <Portrait profile={profile} />
        )}
      </div>
      <div className="card-scrim" aria-hidden="true" />

      {photos.length > 1 ? (
        <>
          <div className="card-segments" aria-hidden="true">
            {photos.map((photo, index) => (
              <span key={`${photo.slice(0, 16)}-${index}`} className={index === current ? 'is-active' : undefined} />
            ))}
          </div>
          <button
            type="button"
            className="card-tap prev"
            aria-label="Previous flat photo"
            aria-disabled={current === 0}
            onClick={() => setPhotoIndex(Math.max(0, current - 1))}
          />
          <button
            type="button"
            className="card-tap next"
            aria-label="Next flat photo"
            aria-disabled={current === photos.length - 1}
            onClick={() => setPhotoIndex(Math.min(photos.length - 1, current + 1))}
          />
        </>
      ) : null}

      <span className="card-score">
        <strong>{score}%</strong> match
      </span>

      <span className="swipe-stamp like" aria-hidden="true">
        Like
      </span>
      <span className="swipe-stamp pass" aria-hidden="true">
        Pass
      </span>

      <div className="card-info">
        <button
          type="button"
          className="card-identity"
          onClick={onOpenDetails}
          aria-haspopup="dialog"
          aria-label={`Open ${name}'s full profile`}
        >
          {hasFlat ? (
            <span className="card-owner">
              <ProfileAvatar profile={profile} size="sm" />
            </span>
          ) : null}
          <span className="card-name">
            {name}
            {age != null ? <span className="card-age">{age}</span> : null}
          </span>
          <span className="card-more" aria-hidden="true">
            <Icon name="chevron-up" size={18} strokeWidth={2.4} />
          </span>
        </button>
        <p className="card-place">
          <Icon name="pin" size={15} />
          <span>{city}</span>
        </p>
        {facts.length > 0 ? (
          <ul className="card-facts">
            {facts.map((fact) => (
              <li key={fact.label}>
                <Icon name={fact.icon} size={14} />
                {fact.value}
              </li>
            ))}
          </ul>
        ) : null}
        {bio ? <p className="card-bio">{bio}</p> : null}
      </div>
    </article>
  )
}
