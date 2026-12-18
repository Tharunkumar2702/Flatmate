import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import {
  CLEANLINESS_LABELS,
  DRINKING_LABELS,
  FOOD_LABELS,
  GUESTS_LABELS,
  HOBBY_OPTIONS,
  LOOKING_FOR_LABELS,
  SLEEP_LABELS,
  SMOKING_LABELS,
  type Cleanliness,
  type Drinking,
  type FoodPreference,
  type GuestsComfort,
  type Hobby,
  type LookingFor,
  type SleepTiming,
  type Smoking,
  type UserProfile,
} from '../types'
import {
  DEFAULT_PHOTO_GRADIENT,
  MAX_BIO_LENGTH,
  MAX_CITY_LENGTH,
  MAX_NAME_LENGTH,
  parseUserProfile,
  sanitizePhotoGradient,
} from '../utils/validate'

const TOTAL_STEPS = 8

type Draft = {
  name: string
  age: string
  bio: string
  city: string
  hobbies: Hobby[]
  sleepTiming: SleepTiming | ''
  smoking: Smoking | ''
  drinking: Drinking | ''
  foodPreference: FoodPreference | ''
  cleanliness: Cleanliness | ''
  guestsComfort: GuestsComfort | ''
  lookingFor: LookingFor | ''
  budgetMin: string
  budgetMax: string
}

const initialDraft = (existing: UserProfile | null): Draft => ({
  name: existing?.name ?? '',
  age: existing?.age ? String(existing.age) : '',
  bio: existing?.bio ?? '',
  city: existing?.city ?? '',
  hobbies: existing?.hobbies ?? [],
  sleepTiming: existing?.sleepTiming ?? '',
  smoking: existing?.smoking ?? '',
  drinking: existing?.drinking ?? '',
  foodPreference: existing?.foodPreference ?? '',
  cleanliness: existing?.cleanliness ?? '',
  guestsComfort: existing?.guestsComfort ?? '',
  lookingFor: existing?.lookingFor ?? '',
  budgetMin: existing ? String(existing.budgetMin) : '10000',
  budgetMax: existing ? String(existing.budgetMax) : '20000',
})

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'FM'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function Onboarding() {
  const { profile, saveProfile } = useApp()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<Draft>(() => initialDraft(profile))

  const progress = ((step + 1) / TOTAL_STEPS) * 100

  const stepGate = useMemo(() => {
    switch (step) {
      case 0: {
        const nameTrim = draft.name.trim()
        const cityTrim = draft.city.trim()
        const ageNum = Number(draft.age)
        const nameOk = nameTrim.length >= 2 && nameTrim.length <= MAX_NAME_LENGTH
        const ageOk =
          draft.age.trim() !== '' &&
          Number.isInteger(ageNum) &&
          ageNum >= 18 &&
          ageNum <= 80
        const cityOk = cityTrim.length >= 2 && cityTrim.length <= MAX_CITY_LENGTH
        const missing: string[] = []
        if (!nameOk) missing.push(`name (2–${MAX_NAME_LENGTH} characters)`)
        if (!ageOk) missing.push('age (18–80)')
        if (!cityOk) missing.push(`city / area (2–${MAX_CITY_LENGTH} characters)`)
        return {
          canContinue: nameOk && ageOk && cityOk,
          hint:
            missing.length > 0
              ? `Fill in ${missing.join(', ')} to continue.`
              : null,
          // Highlight only when the user typed something invalid — not empty defaults
          invalid: {
            name:
              nameTrim.length > 0 &&
              (nameTrim.length < 2 || nameTrim.length > MAX_NAME_LENGTH),
            age: draft.age.trim() !== '' && (ageNum < 18 || ageNum > 80),
            city:
              cityTrim.length > 0 &&
              (cityTrim.length < 2 || cityTrim.length > MAX_CITY_LENGTH),
          },
        }
      }
      case 1: {
        const len = draft.bio.trim().length
        const ok = len >= 20 && len <= MAX_BIO_LENGTH
        return {
          canContinue: ok,
          hint: ok
            ? null
            : len > MAX_BIO_LENGTH
              ? `Bio can be at most ${MAX_BIO_LENGTH} characters.`
              : `Bio needs at least 20 characters (${len}/20).`,
          invalid: { bio: len > 0 && !ok },
        }
      }
      case 2: {
        const count = draft.hobbies.length
        const ok = count >= 2 && count <= 8
        return {
          canContinue: ok,
          hint: ok
            ? null
            : count < 2
              ? `Pick at least 2 hobbies (${count} selected).`
              : 'Pick up to 8 hobbies.',
          invalid: {},
        }
      }
      case 3:
        return {
          canContinue: Boolean(draft.sleepTiming),
          hint: draft.sleepTiming ? null : 'Select a sleep timing to continue.',
          invalid: {},
        }
      case 4: {
        const ok = Boolean(draft.smoking) && Boolean(draft.drinking)
        const missing: string[] = []
        if (!draft.smoking) missing.push('smoking')
        if (!draft.drinking) missing.push('drinking')
        return {
          canContinue: ok,
          hint: ok ? null : `Select your ${missing.join(' and ')} preference.`,
          invalid: {},
        }
      }
      case 5:
        return {
          canContinue: Boolean(draft.foodPreference),
          hint: draft.foodPreference ? null : 'Select a food preference.',
          invalid: {},
        }
      case 6: {
        const ok = Boolean(draft.cleanliness) && Boolean(draft.guestsComfort)
        const missing: string[] = []
        if (!draft.cleanliness) missing.push('cleanliness')
        if (!draft.guestsComfort) missing.push('guests comfort')
        return {
          canContinue: ok,
          hint: ok ? null : `Select ${missing.join(' and ')}.`,
          invalid: {},
        }
      }
      case 7: {
        const min = Number(draft.budgetMin)
        const max = Number(draft.budgetMax)
        const lookingOk = Boolean(draft.lookingFor)
        const budgetOk = min > 0 && max >= min
        return {
          canContinue: lookingOk && budgetOk,
          hint: !lookingOk
            ? "Select what you're looking for."
            : !budgetOk
              ? 'Set a valid budget range (max ≥ min).'
              : null,
          invalid: {},
        }
      }
      default:
        return { canContinue: false, hint: null, invalid: {} }
    }
  }, [draft, step])

  const canContinue = stepGate.canContinue

  const toggleHobby = (hobby: Hobby) => {
    setDraft((d) => {
      const has = d.hobbies.includes(hobby)
      if (has) return { ...d, hobbies: d.hobbies.filter((h) => h !== hobby) }
      if (d.hobbies.length >= 8) return d
      return { ...d, hobbies: [...d.hobbies, hobby] }
    })
  }

  const finish = () => {
    const min = Number(draft.budgetMin)
    const max = Number(draft.budgetMax)
    const next: UserProfile = {
      id: profile?.id ?? 'me',
      name: draft.name.trim(),
      age: Number(draft.age),
      bio: draft.bio.trim(),
      city: draft.city.trim(),
      photoGradient: sanitizePhotoGradient(
        profile?.photoGradient ?? DEFAULT_PHOTO_GRADIENT,
      ),
      photoInitials: initialsFromName(draft.name),
      hobbies: draft.hobbies,
      sleepTiming: draft.sleepTiming as SleepTiming,
      smoking: draft.smoking as Smoking,
      drinking: draft.drinking as Drinking,
      foodPreference: draft.foodPreference as FoodPreference,
      cleanliness: draft.cleanliness as Cleanliness,
      guestsComfort: draft.guestsComfort as GuestsComfort,
      lookingFor: draft.lookingFor as LookingFor,
      budgetMin: min,
      budgetMax: max,
    }
    if (!parseUserProfile(next)) return
    saveProfile(next, true)
    navigate('/discover')
  }

  const next = () => {
    if (step >= TOTAL_STEPS - 1) {
      finish()
      return
    }
    setStep((s) => s + 1)
  }

  const back = () => {
    if (step === 0) {
      navigate('/')
      return
    }
    setStep((s) => s - 1)
  }

  return (
    <div className="app-shell">
      <main className="app-main no-nav">
        <div className="onboarding-header">
          <div className="progress-track" aria-hidden>
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="step-kicker">
            Step {step + 1} of {TOTAL_STEPS}
          </div>
          <StepContent
            draft={draft}
            setDraft={setDraft}
            step={step}
            toggleHobby={toggleHobby}
            invalid={stepGate.invalid}
          />
        </div>

        {stepGate.hint && (
          <p id="onboarding-hint" className="onboarding-hint" role="status">
            {stepGate.hint}
          </p>
        )}

        <div className="onboarding-footer">
          <button type="button" className="btn btn-ghost" onClick={back}>
            Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canContinue}
            onClick={next}
            style={{ opacity: canContinue ? 1 : 0.5 }}
            aria-describedby={stepGate.hint ? 'onboarding-hint' : undefined}
          >
            {step === TOTAL_STEPS - 1 ? 'Start matching' : 'Continue'}
          </button>
        </div>
      </main>
    </div>
  )
}

function RequiredMark() {
  return (
    <span className="field-required" aria-hidden>
      *
    </span>
  )
}

function StepContent({
  step,
  draft,
  setDraft,
  toggleHobby,
  invalid,
}: {
  step: number
  draft: Draft
  setDraft: Dispatch<SetStateAction<Draft>>
  toggleHobby: (h: Hobby) => void
  invalid: Partial<Record<'name' | 'age' | 'city' | 'bio', boolean>>
}) {
  const bioLen = draft.bio.trim().length

  return (
    <div className="onboarding-body" key={step}>
      {step === 0 && (
        <>
          <h1 className="step-title">Who are you?</h1>
          <p className="step-sub">The basics — so people know who they&apos;re matching with.</p>
          <div style={{ marginTop: 20 }}>
            <div className={`field${invalid.name ? ' field-invalid' : ''}`}>
              <label htmlFor="name">
                Name <RequiredMark />
              </label>
              <input
                id="name"
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="Your first name"
                maxLength={MAX_NAME_LENGTH}
                autoComplete="given-name"
                aria-required
                aria-invalid={invalid.name || undefined}
              />
            </div>
            <div className={`field${invalid.age ? ' field-invalid' : ''}`}>
              <label htmlFor="age">
                Age <RequiredMark />
              </label>
              <input
                id="age"
                type="number"
                min={18}
                max={80}
                value={draft.age}
                onChange={(e) => setDraft((d) => ({ ...d, age: e.target.value }))}
                placeholder="e.g. 25"
                inputMode="numeric"
                aria-required
                aria-invalid={invalid.age || undefined}
              />
              <span className="field-help">Must be between 18 and 80</span>
            </div>
            <div className={`field${invalid.city ? ' field-invalid' : ''}`}>
              <label htmlFor="city">
                City / area <RequiredMark />
              </label>
              <input
                id="city"
                value={draft.city}
                onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                placeholder="e.g. Koramangala, Bangalore"
                maxLength={MAX_CITY_LENGTH}
                aria-required
                aria-invalid={invalid.city || undefined}
              />
            </div>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <h1 className="step-title">Your vibe in a few lines</h1>
          <p className="step-sub">Think dating-app bio, but for sharing a kitchen.</p>
          <div style={{ marginTop: 20 }}>
            <div className={`field${invalid.bio ? ' field-invalid' : ''}`}>
              <label htmlFor="bio">
                Bio <RequiredMark />
              </label>
              <textarea
                id="bio"
                value={draft.bio}
                onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                placeholder="Early riser, cook on weekends, looking for a calm flat near the metro…"
                maxLength={MAX_BIO_LENGTH}
                aria-required
                aria-invalid={invalid.bio || undefined}
              />
              <span className={`field-help${bioLen >= 20 ? ' field-help-ok' : ''}`}>
                {bioLen}/20 characters minimum
              </span>
            </div>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="step-title">What do you love?</h1>
          <p className="step-sub">
            Pick 2–8 hobbies <RequiredMark /> — overlap fuels your match score.
          </p>
          <div className="chip-grid" style={{ marginTop: 20 }}>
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
          <p className="field-help" style={{ marginTop: 12 }}>
            {draft.hobbies.length} selected
          </p>
        </>
      )}

      {step === 3 && (
        <>
          <h1 className="step-title">Sleep timings?</h1>
          <p className="step-sub">
            Choose one <RequiredMark /> — early birds and night owls can coexist if they know.
          </p>
          <div className="option-stack" style={{ marginTop: 20 }}>
            {(Object.keys(SLEEP_LABELS) as SleepTiming[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`option-card${draft.sleepTiming === key ? ' selected' : ''}`}
                onClick={() => setDraft((d) => ({ ...d, sleepTiming: key }))}
              >
                {SLEEP_LABELS[key]}
              </button>
            ))}
          </div>
        </>
      )}

      {step === 4 && (
        <>
          <h1 className="step-title">Smoke &amp; drink?</h1>
          <p className="step-sub">Honesty here saves awkward roommate talks later.</p>
          <div style={{ marginTop: 20 }}>
            <p style={{ fontWeight: 700, marginBottom: 10, fontSize: '0.85rem' }}>
              Smoking <RequiredMark />
            </p>
            <div className="option-stack" style={{ marginBottom: 20 }}>
              {(Object.keys(SMOKING_LABELS) as Smoking[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`option-card${draft.smoking === key ? ' selected' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, smoking: key }))}
                >
                  {SMOKING_LABELS[key]}
                </button>
              ))}
            </div>
            <p style={{ fontWeight: 700, marginBottom: 10, fontSize: '0.85rem' }}>
              Drinking <RequiredMark />
            </p>
            <div className="option-stack">
              {(Object.keys(DRINKING_LABELS) as Drinking[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`option-card${draft.drinking === key ? ' selected' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, drinking: key }))}
                >
                  {DRINKING_LABELS[key]}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {step === 5 && (
        <>
          <h1 className="step-title">Food preference</h1>
          <p className="step-sub">
            Pick one <RequiredMark /> — shared fridge diplomacy starts here.
          </p>
          <div className="option-stack" style={{ marginTop: 20 }}>
            {(Object.keys(FOOD_LABELS) as FoodPreference[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`option-card${draft.foodPreference === key ? ' selected' : ''}`}
                onClick={() => setDraft((d) => ({ ...d, foodPreference: key }))}
              >
                {FOOD_LABELS[key]}
              </button>
            ))}
          </div>
        </>
      )}

      {step === 6 && (
        <>
          <h1 className="step-title">Home habits</h1>
          <p className="step-sub">Cleanliness and guests — the classic roommate chat.</p>
          <div style={{ marginTop: 20 }}>
            <p style={{ fontWeight: 700, marginBottom: 10, fontSize: '0.85rem' }}>
              Cleanliness <RequiredMark />
            </p>
            <div className="option-stack" style={{ marginBottom: 20 }}>
              {(Object.keys(CLEANLINESS_LABELS) as Cleanliness[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`option-card${draft.cleanliness === key ? ' selected' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, cleanliness: key }))}
                >
                  {CLEANLINESS_LABELS[key]}
                </button>
              ))}
            </div>
            <p style={{ fontWeight: 700, marginBottom: 10, fontSize: '0.85rem' }}>
              Guests &amp; parties <RequiredMark />
            </p>
            <div className="option-stack">
              {(Object.keys(GUESTS_LABELS) as GuestsComfort[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`option-card${draft.guestsComfort === key ? ' selected' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, guestsComfort: key }))}
                >
                  {GUESTS_LABELS[key]}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {step === 7 && (
        <>
          <h1 className="step-title">Budget &amp; search</h1>
          <p className="step-sub">What you&apos;re looking for and what you can spend.</p>
          <div style={{ marginTop: 20 }}>
            <p style={{ fontWeight: 700, marginBottom: 10, fontSize: '0.85rem' }}>
              Looking for <RequiredMark />
            </p>
            <div className="option-stack" style={{ marginBottom: 20 }}>
              {(Object.keys(LOOKING_FOR_LABELS) as LookingFor[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`option-card${draft.lookingFor === key ? ' selected' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, lookingFor: key }))}
                >
                  {LOOKING_FOR_LABELS[key]}
                </button>
              ))}
            </div>
            <div className="range-row">
              <div className="field">
                <label htmlFor="budgetMin">Budget min (₹)</label>
                <input
                  id="budgetMin"
                  type="number"
                  min={1000}
                  step={500}
                  value={draft.budgetMin}
                  onChange={(e) => setDraft((d) => ({ ...d, budgetMin: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="budgetMax">Budget max (₹)</label>
                <input
                  id="budgetMax"
                  type="number"
                  min={1000}
                  step={500}
                  value={draft.budgetMax}
                  onChange={(e) => setDraft((d) => ({ ...d, budgetMax: e.target.value }))}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
