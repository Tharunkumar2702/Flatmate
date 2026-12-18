import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BottomNav } from '../components/BottomNav'
import { FlatPhoto } from '../components/FlatPhoto'
import { FlatPhotoPicker } from '../components/FlatPhotoPicker'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { PhotoPicker } from '../components/PhotoPicker'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { useApp } from '../context/AppContext'
import {
  CLEANLINESS_LABELS,
  DRINKING_LABELS,
  FOOD_LABELS,
  GUESTS_LABELS,
  LOOKING_FOR_LABELS,
  SLEEP_LABELS,
  SMOKING_LABELS,
  type Cleanliness,
  type Drinking,
  type FoodPreference,
  type GuestsComfort,
  type SleepTiming,
  type Smoking,
  type UserProfile,
  HOBBY_OPTIONS,
  type Hobby,
} from '../types'
import { formatBudget } from '../utils/compatibility'
import { lifestyleFacts } from '../utils/profileView'
import {
  MAX_BIO_LENGTH,
  MAX_CITY_LENGTH,
  MAX_NAME_LENGTH,
  parseUserProfile,
  profileSaveError,
  sanitizeAvatarId,
  sanitizeFlatPhotos,
  sanitizePhotoDataUrl,
  sanitizePhotoGradient,
} from '../utils/validate'

export function Profile() {
  const { profile, saveProfile, resetApp, lockSession, state } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const editRequest = (location.state as { edit?: unknown } | null)?.edit
  const [editing, setEditing] = useState(() => Boolean(editRequest))

  const stopEditing = () => {
    setEditing(false)
    if (editRequest) navigate(location.pathname, { replace: true, state: null })
  }

  if (!profile) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <PageHeader title="Profile" />
          <div className="empty-state">
            <h2>No profile yet</h2>
            <p>Set your preferences to start discovering flatmates.</p>
            <Link to="/onboarding" className="btn btn-primary">
              Create profile
            </Link>
          </div>
        </main>
        <BottomNav />
      </div>
    )
  }

  const flatPhotos = profile.lookingFor === 'seeking_flatmate' ? profile.flatPhotos : []
  const facts = lifestyleFacts(profile)

  return (
    <div className="app-shell">
      <main className="app-main">
        <PageHeader title={editing ? 'Edit profile' : 'Profile'} />

        <section className="profile-hero" aria-label="Your profile">
          <ProfileAvatar profile={profile} size="lg" />
          <div className="profile-hero-text">
            <h2>
              {profile.name}, {profile.age}
            </h2>
            <p>
              <Icon name="pin" size={15} />
              {profile.city}
            </p>
          </div>
        </section>

        {editing ? (
          <ProfileEditor
            profile={profile}
            focusArea={editRequest === 'area'}
            onCancel={stopEditing}
            onSave={(next) => {
              const parsed = parseUserProfile(next)
              if (!parsed) return
              saveProfile(parsed, true)
              stopEditing()
            }}
          />
        ) : (
          <>
            <section className="card-section">
              <h2>About</h2>
              <p className="prose">{profile.bio}</p>
            </section>

            <section className="card-section">
              <h2>Search</h2>
              <div className="tag-row">
                <span className="tag">
                  <Icon
                    name={profile.lookingFor === 'seeking_flatmate' ? 'home' : 'search'}
                    size={14}
                  />
                  {profile.lookingFor ? LOOKING_FOR_LABELS[profile.lookingFor] : 'Choose on Discover'}
                </span>
                <span className="tag">
                  <Icon name="wallet" size={14} />
                  {formatBudget(profile.budgetMin, profile.budgetMax)} / mo
                </span>
              </div>
            </section>

            <section className="card-section">
              <h2>Lifestyle</h2>
              <dl className="fact-grid">
                {facts
                  .filter((fact) => fact.label !== 'Budget')
                  .map((fact) => (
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

            {flatPhotos.length > 0 ? (
              <section className="card-section">
                <h2>The flat</h2>
                <div className="flat-picker-grid">
                  {flatPhotos.map((photo, index) => (
                    <div key={`${photo.slice(0, 24)}-${index}`} className="flat-picker-item">
                      <FlatPhoto photo={photo} alt={`Flat photo ${index + 1}`} />
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="card-section">
              <h2>Hobbies</h2>
              <ul className="tag-row">
                {profile.hobbies.map((h) => (
                  <li key={h} className="tag">
                    {h}
                  </li>
                ))}
              </ul>
            </section>

            <section className="card-section">
              <h2>Activity</h2>
              <dl className="stat-row">
                <div>
                  <dt>Likes</dt>
                  <dd>{state.likes.length}</dd>
                </div>
                <div>
                  <dt>Passes</dt>
                  <dd>{state.passes.length}</dd>
                </div>
                <div>
                  <dt>Matches</dt>
                  <dd>{state.matches.length}</dd>
                </div>
              </dl>
            </section>

            <div className="action-stack">
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={() => setEditing(true)}
              >
                <Icon name="edit" size={18} />
                Edit preferences
              </button>
              <Link to="/onboarding" className="btn btn-secondary btn-block">
                <Icon name="refresh" size={18} />
                Redo onboarding
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => {
                  lockSession()
                  navigate('/login', { replace: true })
                }}
              >
                <Icon name="lock" size={18} />
                Lock this device
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost btn-block"
                onClick={() => {
                  if (
                    window.confirm(
                      'Reset profile, likes, matches, passphrase, and the stored encryption key on this device?',
                    )
                  ) {
                    void resetApp().then(() => navigate('/', { replace: true }))
                  }
                }}
              >
                <Icon name="trash" size={18} />
                Reset app data
              </button>
            </div>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  )
}

function ProfileEditor({
  profile,
  focusArea,
  onSave,
  onCancel,
}: {
  profile: UserProfile
  focusArea: boolean
  onSave: (p: UserProfile) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(profile)
  const [error, setError] = useState<string | null>(null)

  const toggleHobby = (hobby: Hobby) => {
    setDraft((d) => {
      const has = d.hobbies.includes(hobby)
      if (has) return { ...d, hobbies: d.hobbies.filter((h) => h !== hobby) }
      if (d.hobbies.length >= 8) return d
      return { ...d, hobbies: [...d.hobbies, hobby] }
    })
  }

  return (
    <div className="edit-panel">
      <section className="card-section">
        <h2>Photo</h2>
        <PhotoPicker
          avatarId={sanitizeAvatarId(draft.avatarId)}
          photoDataUrl={sanitizePhotoDataUrl(draft.photoDataUrl)}
          onChange={({ avatarId, photoDataUrl }) =>
            setDraft((d) => ({ ...d, avatarId, photoDataUrl }))
          }
        />
      </section>

      <section className="card-section">
        <h2>Basics</h2>
        <div className="field">
          <label htmlFor="edit-name">Name</label>
          <input
            id="edit-name"
            value={draft.name}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="given-name"
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="edit-age">Age</label>
          <input
            id="edit-age"
            type="number"
            inputMode="numeric"
            value={draft.age}
            onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label htmlFor="edit-city">City / area</label>
          <input
            id="edit-city"
            value={draft.city}
            maxLength={MAX_CITY_LENGTH}
            autoFocus={focusArea}
            onChange={(e) => setDraft({ ...draft, city: e.target.value })}
          />
          <span className="field-help">Discover shows only people near this area.</span>
        </div>
        <div className="field">
          <label htmlFor="edit-bio">Bio</label>
          <textarea
            id="edit-bio"
            value={draft.bio}
            maxLength={MAX_BIO_LENGTH}
            onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
          />
        </div>
      </section>

      <section className="card-section">
        <h2>Hobbies</h2>
        <div className="chip-grid">
          {HOBBY_OPTIONS.map((hobby) => (
            <button
              key={hobby}
              type="button"
              className={`chip${draft.hobbies.includes(hobby) ? ' selected' : ''}`}
              aria-pressed={draft.hobbies.includes(hobby)}
              onClick={() => toggleHobby(hobby)}
            >
              {hobby}
            </button>
          ))}
        </div>
      </section>

      <section className="card-section">
        <h2>Lifestyle</h2>
        <SelectField
          label="Sleep"
          value={draft.sleepTiming}
          options={SLEEP_LABELS}
          onChange={(v) => setDraft({ ...draft, sleepTiming: v as SleepTiming })}
        />
        <SelectField
          label="Smoking"
          value={draft.smoking}
          options={SMOKING_LABELS}
          onChange={(v) => setDraft({ ...draft, smoking: v as Smoking })}
        />
        <SelectField
          label="Drinking"
          value={draft.drinking}
          options={DRINKING_LABELS}
          onChange={(v) => setDraft({ ...draft, drinking: v as Drinking })}
        />
        <SelectField
          label="Food"
          value={draft.foodPreference}
          options={FOOD_LABELS}
          onChange={(v) => setDraft({ ...draft, foodPreference: v as FoodPreference })}
        />
        <SelectField
          label="Cleanliness"
          value={draft.cleanliness}
          options={CLEANLINESS_LABELS}
          onChange={(v) => setDraft({ ...draft, cleanliness: v as Cleanliness })}
        />
        <SelectField
          label="Guests"
          value={draft.guestsComfort}
          options={GUESTS_LABELS}
          onChange={(v) => setDraft({ ...draft, guestsComfort: v as GuestsComfort })}
        />
        <SelectField
          label="Looking for"
          value={draft.lookingFor ?? ''}
          options={LOOKING_FOR_LABELS}
          onChange={(v) =>
            setDraft({
              ...draft,
              lookingFor: v === 'seeking_flatmate' || v === 'room_in_flat' ? v : null,
            })
          }
        />
        <div className="range-row">
          <div className="field">
            <label htmlFor="edit-bmin">Budget min</label>
            <input
              id="edit-bmin"
              type="number"
              inputMode="numeric"
              value={draft.budgetMin}
              onChange={(e) => setDraft({ ...draft, budgetMin: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-bmax">Budget max</label>
            <input
              id="edit-bmax"
              type="number"
              inputMode="numeric"
              value={draft.budgetMax}
              onChange={(e) => setDraft({ ...draft, budgetMax: Number(e.target.value) })}
            />
          </div>
        </div>
      </section>

      {draft.lookingFor === 'seeking_flatmate' ? (
        <section className="card-section">
          <h2>The flat</h2>
          <FlatPhotoPicker
            photos={draft.flatPhotos}
            onChange={(flatPhotos) => setDraft((d) => ({ ...d, flatPhotos }))}
          />
        </section>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="action-stack">
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            const lookingFor = draft.lookingFor
            const next = {
              ...draft,
              name: draft.name.trim(),
              city: draft.city.trim(),
              bio: draft.bio.trim(),
              photoGradient: sanitizePhotoGradient(draft.photoGradient),
              avatarId: sanitizeAvatarId(draft.avatarId),
              photoDataUrl: sanitizePhotoDataUrl(draft.photoDataUrl),
              flatPhotos:
                lookingFor === 'seeking_flatmate'
                  ? sanitizeFlatPhotos(draft.flatPhotos, lookingFor)
                  : [],
            }
            const saveError = profileSaveError(next)
            if (saveError) {
              setError(saveError)
              return
            }
            setError(null)
            onSave(next)
          }}
        >
          Save changes
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: Record<string, string>
  onChange: (v: string) => void
}) {
  const id = `edit-${label.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {value === '' ? (
          <option value="" disabled>
            Choose on Discover
          </option>
        ) : null}
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </div>
  )
}
