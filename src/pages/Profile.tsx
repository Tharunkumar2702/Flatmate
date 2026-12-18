import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BottomNav } from '../components/BottomNav'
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
  type LookingFor,
  type SleepTiming,
  type Smoking,
  type UserProfile,
  HOBBY_OPTIONS,
  type Hobby,
} from '../types'
import { formatBudget } from '../utils/compatibility'
import {
  MAX_BIO_LENGTH,
  MAX_CITY_LENGTH,
  MAX_NAME_LENGTH,
  parseUserProfile,
  profileSaveError,
  sanitizePhotoGradient,
} from '../utils/validate'

export function Profile() {
  const { profile, saveProfile, resetApp, lockSession, state } = useApp()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)

  if (!profile) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <div className="empty-state">
            <h2>No profile yet</h2>
            <p>Set your preferences to start discovering flatmates.</p>
            <Link to="/onboarding" className="btn btn-primary" style={{ marginTop: 16 }}>
              Create profile
            </Link>
          </div>
        </main>
        <BottomNav />
      </div>
    )
  }

  return (
    <div className="app-shell">
      <main className="app-main">
        <div className="profile-hero">
          <div
            className="profile-avatar"
            style={{ background: sanitizePhotoGradient(profile.photoGradient) }}
            aria-hidden
          >
            {profile.photoInitials}
          </div>
          <h1>
            {profile.name}, {profile.age}
          </h1>
          <p>{profile.city}</p>
        </div>

        {editing ? (
          <ProfileEditor
            profile={profile}
            onCancel={() => setEditing(false)}
            onSave={(next) => {
              const parsed = parseUserProfile(next)
              if (!parsed) return
              saveProfile(parsed, true)
              setEditing(false)
            }}
          />
        ) : (
          <>
            <section className="profile-section">
              <h2>About</h2>
              <p style={{ color: 'var(--ink-soft)', fontSize: '0.92rem' }}>{profile.bio}</p>
            </section>

            <section className="profile-section">
              <h2>Lifestyle</h2>
              <div className="pref-row">
                <span className="pref-pill">{SLEEP_LABELS[profile.sleepTiming]}</span>
                <span className="pref-pill">Smoke: {SMOKING_LABELS[profile.smoking]}</span>
                <span className="pref-pill">{DRINKING_LABELS[profile.drinking]}</span>
                <span className="pref-pill">{FOOD_LABELS[profile.foodPreference]}</span>
                <span className="pref-pill">{CLEANLINESS_LABELS[profile.cleanliness]}</span>
                <span className="pref-pill">{GUESTS_LABELS[profile.guestsComfort]}</span>
              </div>
            </section>

            <section className="profile-section">
              <h2>Search</h2>
              <div className="pref-row">
                <span className="pref-pill">{LOOKING_FOR_LABELS[profile.lookingFor]}</span>
                <span className="pref-pill">
                  {formatBudget(profile.budgetMin, profile.budgetMax)} / mo
                </span>
              </div>
            </section>

            <section className="profile-section">
              <h2>Hobbies</h2>
              <div className="hobby-row">
                {profile.hobbies.map((h) => (
                  <span key={h} className="hobby-pill">
                    {h}
                  </span>
                ))}
              </div>
            </section>

            <section className="profile-section">
              <h2>Activity</h2>
              <p style={{ color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
                {state.likes.length} likes · {state.passes.length} passes ·{' '}
                {state.matches.length} matches
              </p>
            </section>

            <div className="profile-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={() => setEditing(true)}>
                Edit preferences
              </button>
              <Link to="/onboarding" className="btn btn-ghost btn-block">
                Redo onboarding
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => {
                  lockSession()
                  navigate('/login')
                }}
              >
                Lock this device
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => {
                  if (
                    window.confirm(
                      'Reset profile, likes, matches, passphrase, and the stored encryption key on this device?',
                    )
                  ) {
                    void resetApp().then(() => navigate('/'))
                  }
                }}
              >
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
  onSave,
  onCancel,
}: {
  profile: UserProfile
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
      <section className="profile-section">
        <h2>Basics</h2>
        <div className="field">
          <label htmlFor="edit-name">Name</label>
            <input
            id="edit-name"
            value={draft.name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="edit-age">Age</label>
          <input
            id="edit-age"
            type="number"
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
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
            />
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

      <section className="profile-section">
        <h2>Hobbies</h2>
        <div className="chip-grid">
          {HOBBY_OPTIONS.map((hobby) => (
            <button
              key={hobby}
              type="button"
              className={`chip${draft.hobbies.includes(hobby) ? ' selected' : ''}`}
              onClick={() => toggleHobby(hobby)}
            >
              {hobby}
            </button>
          ))}
        </div>
      </section>

      <section className="profile-section">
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
          value={draft.lookingFor}
          options={LOOKING_FOR_LABELS}
          onChange={(v) => setDraft({ ...draft, lookingFor: v as LookingFor })}
        />
        <div className="range-row">
          <div className="field">
            <label htmlFor="edit-bmin">Budget min</label>
            <input
              id="edit-bmin"
              type="number"
              value={draft.budgetMin}
              onChange={(e) => setDraft({ ...draft, budgetMin: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-bmax">Budget max</label>
            <input
              id="edit-bmax"
              type="number"
              value={draft.budgetMax}
              onChange={(e) => setDraft({ ...draft, budgetMax: Number(e.target.value) })}
            />
          </div>
        </div>
      </section>

      {error ? (
        <p className="onboarding-hint" role="alert">
          {error}
        </p>
      ) : null}

      <div className="profile-actions">
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            const next = {
              ...draft,
              name: draft.name.trim(),
              city: draft.city.trim(),
              bio: draft.bio.trim(),
              photoGradient: sanitizePhotoGradient(draft.photoGradient),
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
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </div>
  )
}
