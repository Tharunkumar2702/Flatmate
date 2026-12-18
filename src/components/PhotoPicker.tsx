import { useRef, useState } from 'react'
import { AVATAR_IDS, AVATAR_LABELS, type AvatarId } from '../types'
import { avatarImageSrc, illustrationSrc, NEUTRAL_AVATAR_SRC } from '../utils/avatars'
import { readProfilePhoto } from '../utils/photos'
import { sanitizeAvatarId, sanitizePhotoDataUrl } from '../utils/validate'

export function PhotoPicker({
  avatarId,
  photoDataUrl,
  onChange,
}: {
  avatarId: AvatarId | null
  photoDataUrl: string | null
  onChange: (next: { avatarId: AvatarId | null; photoDataUrl: string | null }) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const photo = sanitizePhotoDataUrl(photoDataUrl)
  const chosenAvatar = sanitizeAvatarId(avatarId)
  const previewSrc = photo ?? (chosenAvatar ? avatarImageSrc(chosenAvatar) : NEUTRAL_AVATAR_SRC)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const nextPhoto = await readProfilePhoto(file)
      onChange({ avatarId: chosenAvatar, photoDataUrl: nextPhoto })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not use that photo.')
    }
  }

  return (
    <div className="photo-picker">
      <div className="photo-picker-preview">
        <img
          src={previewSrc}
          alt={photo ? 'Your profile photo' : 'Your profile avatar'}
        />
      </div>
      <div className="photo-picker-actions">
        <button type="button" className="btn btn-secondary" onClick={() => inputRef.current?.click()}>
          Upload a photo
        </button>
        {photo ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onChange({ avatarId: chosenAvatar, photoDataUrl: null })}
          >
            Use an avatar instead
          </button>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            void onFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      <p className="step-sub">Or pick an avatar. You can change this later.</p>
      <div className="avatar-grid" role="listbox" aria-label="Illustrated avatars">
        {AVATAR_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="option"
            aria-label={AVATAR_LABELS[id]}
            aria-selected={!photo && chosenAvatar === id}
            className={`avatar-choice${!photo && chosenAvatar === id ? ' selected' : ''}`}
            onClick={() => onChange({ avatarId: id, photoDataUrl: null })}
          >
            <img src={illustrationSrc(id)} alt="" />
          </button>
        ))}
      </div>
      {error ? (
        <p className="onboarding-hint" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
