import { useRef, useState } from 'react'
import { MAX_FLAT_PHOTOS } from '../utils/validate'
import { readProfilePhoto } from '../utils/photos'
import { FlatPhoto } from './FlatPhoto'

export function FlatPhotoPicker({
  photos,
  onChange,
}: {
  photos: string[]
  onChange: (photos: string[]) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => {
    if (!file || photos.length >= MAX_FLAT_PHOTOS) return
    setError(null)
    try {
      const photo = await readProfilePhoto(file)
      onChange([...photos, photo].slice(0, MAX_FLAT_PHOTOS))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not use that photo.')
    }
  }

  return (
    <div className="flat-picker">
      <div className="flat-picker-grid">
        {photos.map((photo, index) => (
          <div key={`${photo.slice(0, 24)}-${index}`} className="flat-picker-item">
            <FlatPhoto photo={photo} alt={`Flat photo ${index + 1}`} />
            <button
              type="button"
              className="flat-picker-remove"
              onClick={() => onChange(photos.filter((_, i) => i !== index))}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      {photos.length < MAX_FLAT_PHOTOS ? (
        <button type="button" className="btn btn-secondary" onClick={() => inputRef.current?.click()}>
          Add a flat photo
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
      <p className="step-sub">Optional. Add up to {MAX_FLAT_PHOTOS} photos of the flat you already have.</p>
      {error ? (
        <p className="onboarding-hint" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
