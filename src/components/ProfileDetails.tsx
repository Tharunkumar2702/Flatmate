import { FlatPhoto } from './FlatPhoto'
import { Icon } from './Icon'
import { ProfileAvatar } from './ProfileAvatar'
import { LOOKING_FOR_LABELS, type UserProfile } from '../types'
import {
  asCount,
  asText,
  flatPhotoList,
  hobbyList,
  lifestyleFacts,
  scoreOf,
} from '../utils/profileView'

/** Full profile for the details sheet. The swipe card stays a summary that never scrolls. */
export function ProfileDetails({
  profile,
  compatibility,
  titleId,
}: {
  profile: UserProfile
  compatibility: number
  titleId: string
}) {
  const name = asText(profile.name, 'Flatmate')
  const age = asCount(profile.age)
  const city = asText(profile.city, 'Nearby')
  const bio = asText(profile.bio)
  const photos = flatPhotoList(profile.flatPhotos)
  const hobbies = hobbyList(profile.hobbies)
  const facts = lifestyleFacts(profile)
  const role = profile.lookingFor ? LOOKING_FOR_LABELS[profile.lookingFor] : null

  return (
    <div className="details">
      {photos.length > 0 ? (
        <div className="details-gallery" role="group" aria-label={`${name}'s flat photos`}>
          {photos.map((photo, index) => (
            <div key={`${photo.slice(0, 16)}-${index}`} className="details-photo">
              <FlatPhoto photo={photo} alt={`${name}'s flat, photo ${index + 1} of ${photos.length}`} />
            </div>
          ))}
        </div>
      ) : null}

      <div className="details-head">
        <ProfileAvatar profile={profile} size="lg" />
        <div className="details-identity">
          <h2 id={titleId} className="details-name">
            {name}
            {age != null ? <span className="details-age">, {age}</span> : null}
          </h2>
          <p className="details-place">
            <Icon name="pin" size={15} />
            {city}
          </p>
        </div>
      </div>

      <div className="tag-row">
        <span className="tag tag-strong">{scoreOf(compatibility)}% match</span>
        {role ? (
          <span className="tag">
            <Icon name={profile.lookingFor === 'seeking_flatmate' ? 'home' : 'search'} size={14} />
            {role}
          </span>
        ) : null}
      </div>

      {bio ? (
        <section className="details-section">
          <h3>About</h3>
          <p className="details-bio">{bio}</p>
        </section>
      ) : null}

      {facts.length > 0 ? (
        <section className="details-section">
          <h3>Lifestyle</h3>
          <dl className="fact-grid">
            {facts.map((fact) => (
              <div key={fact.label} className="fact">
                <span className="fact-icon" aria-hidden="true">
                  <Icon name={fact.icon} size={18} />
                </span>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {hobbies.length > 0 ? (
        <section className="details-section">
          <h3>Hobbies</h3>
          <ul className="tag-row">
            {hobbies.map((hobby) => (
              <li key={hobby} className="tag">
                {hobby}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
