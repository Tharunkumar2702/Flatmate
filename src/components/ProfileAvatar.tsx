import type { UserProfile } from '../types'
import { avatarImageSrc } from '../utils/avatars'
import { sanitizePhotoDataUrl } from '../utils/validate'

export function ProfileAvatar({
  profile,
  size = 'md',
}: {
  profile: Pick<UserProfile, 'avatarId' | 'photoDataUrl'>
  size?: 'sm' | 'md' | 'lg'
}) {
  const photo = sanitizePhotoDataUrl(profile.photoDataUrl)
  const src = photo ?? avatarImageSrc(profile.avatarId)

  return (
    <span className={`profile-avatar-face size-${size}`} aria-hidden>
      <img src={src} alt="" />
    </span>
  )
}
