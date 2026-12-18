import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PhotoPicker } from '../components/PhotoPicker'
import { useApp } from '../context/AppContext'
import {
  CLEANLINESS_LABELS,
  DRINKING_LABELS,
  FOOD_LABELS,
  GUESTS_LABELS,
  HOBBY_OPTIONS,
  SLEEP_LABELS,
  SMOKING_LABELS,
  type AvatarId,
  type Cleanliness,
  type Drinking,
  type FoodPreference,
  type GuestsComfort,
  type Hobby,
  type SleepTiming,
  type Smoking,
  type UserProfile,
} from '../types'
import { useSafeBack } from '../utils/overlay'
import {
  DEFAULT_PHOTO_GRADIENT,
  MAX_BIO_LENGTH,
  MAX_CITY_LENGTH,
  MAX_NAME_LENGTH,
  parseUserProfile,
  sanitizeAvatarId,
  sanitizePhotoDataUrl,
  sanitizePhotoGradient,
} from '../utils/validate'

const STEP_BASICS = 0
const STEP_PHOTO = 1
const STEP_BIO = 2
const STEP_HOBBIES = 3
const STEP_SLEEP = 4
const STEP_SMOKE_DRINK = 5
const STEP_FOOD = 6
const STEP_HOME = 7
const STEP_SEARCH = 8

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
  budgetMin: string
  budgetMax: string
  avatarId: AvatarId | null
  photoDataUrl: string | null
}

type Invalid = Partial<Record<'name' | 'age' | 'city' | 'bio', boolean>>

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
  budgetMin: existing ? String(existing.budgetMin) : '10000',
  budgetMax: existing ? String(existing.budgetMax) : '20000',
  avatarId: existing ? sanitizeAvatarId(existing.avatarId) : null,
  photoDataUrl: existing ? sanitizePhotoDataUrl(existing.photoDataUrl) : null,
})

const ONBOARDING_STEPS = 9

function gateFor(
  step: number,
  draft: Draft,
): { canContinue: boolean; hint: string | null; invalid: Invalid } {
  switch (step) {
    case STEP_BASICS: {
      const nameTrim = draft.name.trim()
      const cityTrim = draft.city.trim()
      const ageNum = Number(draft.age)
      const nameOk = nameTrim.length >= 2 && nameTrim.length <= MAX_NAME_LENGTH
      const ageOk =
        draft.age.trim() !== '' && Number.isInteger(ageNum) && ageNum >= 18 && ageNum <= 80
      const cityOk = cityTrim.length >= 2 && cityTrim.length <= MAX_CITY_LENGTH
      const missing: string[] = []
      if (!nameOk) missing.push(`name (2–${MAX_NAME_LENGTH} characters)`)
      if (!ageOk) missing.push('age (18–80)')
      if (!cityOk) missing.push(`city / area (2–${MAX_CITY_LENGTH} characters)`)
      return {
        canContinue: nameOk && ageOk && cityOk,
        hint: missing.length > 0 ? `Fill in ${missing.join(', ')} to continue.` : null,
        // Highlight only when the user typed something invalid — not empty defaults
        invalid: {
          name: nameTrim.length > 0 && (nameTrim.length < 2 || nameTrim.length > MAX_NAME_LENGTH),
          age: draft.age.trim() !== '' && (ageNum < 18 || ageNum > 80),
          city: cityTrim.length > 0 && (cityTrim.length < 2 || cityTrim.length > MAX_CITY_LENGTH),
        },
      }
    }
    case STEP_PHOTO: {
      const photoOk = Boolean(sanitizePhotoDataUrl(draft.photoDataUrl))
      const avatarOk = Boolean(sanitizeAvatarId(draft.avatarId))
      const ok = photoOk || avatarOk
      return {
        canContinue: ok,
        hint: ok ? null : 'Upload a photo or pick an avatar to continue.',
        invalid: {},
      }
    }
    case STEP_BIO: {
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
    case STEP_HOBBIES: {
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
    case STEP_SLEEP:
      return {
        canContinue: Boolean(draft.sleepTiming),
        hint: draft.sleepTiming ? null : 'Select a sleep timing to continue.',
        invalid: {},
      }
    case STEP_SMOKE_DRINK: {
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
    case STEP_FOOD:
      return {
        canContinue: Boolean(draft.foodPreference),
        hint: draft.foodPreference ? null : 'Select a food preference.',
        invalid: {},
      }
    case STEP_HOME: {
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
    case STEP_SEARCH: {
      const min = Number(draft.budgetMin)
      const max = Number(draft.budgetMax)
      const budgetOk = min > 0 && max >= min
      return {
        canContinue: budgetOk,
        hint: budgetOk ? null : 'Set a valid budget range (max ≥ min).',
        invalid: {},
      }
    }
    default:
      return { canContinue: false, hint: null, invalid: {} }
  }
}

function stepFromState(state: unknown): number {
  const step = (state as { step?: unknown } | null)?.step
  return typeof step === 'number' && Number.isInteger(step) && step >= 0 && step < ONBOARDING_STEPS
    ? step
    : 0
}

export function Onboarding() {
  const { profile, saveProfile } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const leave = useSafeBack('/')
  const step = stepFromState(location.state)
  const [draft, setDraft] = useState<Draft>(() => initialDraft(profile))
  const finishing = useRef(false)
  const titleRef = useRef<HTMLDivElement>(null)
  const firstRender = useRef(true)

  const totalSteps = ONBOARDING_STEPS
  const isLastStep = step >= totalSteps - 1
  const stepGate = useMemo(() => gateFor(step, draft), [draft, step])
  const canContinue = stepGate.canContinue

  // Steps are history entries, so Android Back and browser Back return one step at a time.
  // A reload keeps the entry but not the draft, so fall back to the first unfinished step.
  useEffect(() => {
    if (finishing.current) return
    for (let earlier = 0; earlier < step; earlier += 1) {
      if (!gateFor(earlier, draft).canContinue) {
        navigate('/onboarding', { replace: true, state: { step: earlier } })
        return
      }
    }
  }, [draft, navigate, step])

  // Finishing first walks back to the step-0 entry, then swaps it for Discover,
  // so Back from Discover never lands inside onboarding again.
  useEffect(() => {
    if (finishing.current && step === 0) {
      finishing.current = false
      navigate('/discover', { replace: true })
    }
  }, [navigate, step])

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    window.scrollTo(0, 0)
    titleRef.current?.querySelector<HTMLElement>('.step-title')?.focus({ preventScroll: true })
  }, [step])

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
    const lookingFor = profile?.lookingFor ?? null
    const next: UserProfile = {
      id: profile?.id ?? 'me',
      name: draft.name.trim(),
      age: Number(draft.age),
      bio: draft.bio.trim(),
      city: draft.city.trim(),
      photoGradient: sanitizePhotoGradient(profile?.photoGradient ?? DEFAULT_PHOTO_GRADIENT),
      photoInitials: profile?.photoInitials ?? '',
      avatarId: sanitizeAvatarId(draft.avatarId),
      photoDataUrl: sanitizePhotoDataUrl(draft.photoDataUrl),
      flatPhotos: lookingFor === 'seeking_flatmate' ? (profile?.flatPhotos ?? []) : [],
      hobbies: draft.hobbies,
      sleepTiming: draft.sleepTiming as SleepTiming,
      smoking: draft.smoking as Smoking,
      drinking: draft.drinking as Drinking,
      foodPreference: draft.foodPreference as FoodPreference,
      cleanliness: draft.cleanliness as Cleanliness,
      guestsComfort: draft.guestsComfort as GuestsComfort,
      lookingFor,
      budgetMin: min,
      budgetMax: max,
    }
    if (!parseUserProfile(next)) return
    saveProfile(next, true)
    finishing.current = true
    if (step > 0) navigate(-step)
    else navigate('/discover', { replace: true })
  }

  const next = () => {
    if (!canContinue) return
    if (isLastStep) {
      finish()
      return
    }
    navigate('/onboarding', { state: { step: step + 1 } })
  }

  const back = () => {
    if (step > 0) navigate(-1)
    else leave()
  }

  return (
    <div className="app-shell">
      <main className="onboarding">
        <div className="top-bar onboarding-top">
          <div
            className="progress"
            role="progressbar"
            aria-label="Onboarding progress"
            aria-valuemin={1}
            aria-valuemax={totalSteps}
            aria-valuenow={step + 1}
            aria-valuetext={`Step ${step + 1} of ${totalSteps}`}
          >
            <span
              className="progress-fill"
              style={{ transform: `scaleX(${(step + 1) / totalSteps})` }}
            />
          </div>
          <span className="progress-count" aria-hidden="true">
            {step + 1}/{totalSteps}
          </span>
        </div>

        <div ref={titleRef}>
          <StepContent
            draft={draft}
            setDraft={setDraft}
            step={step}
            toggleHobby={toggleHobby}
            invalid={stepGate.invalid}
          />
        </div>

        {stepGate.hint ? (
          <p id="onboarding-hint" className="onboarding-hint" role="status">
            {stepGate.hint}
          </p>
        ) : null}

        <div className="onboarding-footer">
          <button type="button" className="btn btn-ghost" onClick={back}>
            Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canContinue}
            onClick={next}
            aria-describedby={stepGate.hint ? 'onboarding-hint' : undefined}
          >
            {isLastStep ? 'Start matching' : 'Continue'}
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

function OptionButton({
  selected,
  onSelect,
  children,
}: {
  selected: boolean
  onSelect: () => void
  children: string
}) {
  return (
    <button
      type="button"
      className={`option-card${selected ? ' selected' : ''}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span>{children}</span>
      <span className="option-mark" aria-hidden="true" />
    </button>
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
  invalid: Invalid
}) {
  const bioLen = draft.bio.trim().length

  return (
    <div className="onboarding-body" key={step}>
      {step === STEP_BASICS && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Who are you?
          </h1>
          <p className="step-sub">The basics — so people know who they&apos;re matching with.</p>
          <div className="step-fields">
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
                enterKeyHint="next"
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
                enterKeyHint="next"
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
                autoComplete="address-level2"
                enterKeyHint="done"
                aria-required
                aria-invalid={invalid.city || undefined}
              />
            </div>
          </div>
        </>
      )}

      {step === STEP_PHOTO && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Add a photo
          </h1>
          <p className="step-sub">
            Upload a photo or pick an avatar <RequiredMark /> — this is what people see first.
          </p>
          <div className="step-fields">
            <PhotoPicker
              avatarId={draft.avatarId}
              photoDataUrl={draft.photoDataUrl}
              onChange={({ avatarId, photoDataUrl }) =>
                setDraft((d) => ({
                  ...d,
                  avatarId,
                  photoDataUrl,
                }))
              }
            />
          </div>
        </>
      )}

      {step === STEP_BIO && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Your vibe in a few lines
          </h1>
          <p className="step-sub">Think dating-app bio, but for sharing a kitchen.</p>
          <div className="step-fields">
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

      {step === STEP_HOBBIES && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            What do you love?
          </h1>
          <p className="step-sub">
            Pick 2–8 hobbies <RequiredMark /> — overlap fuels your match score.
          </p>
          <div className="chip-grid step-fields">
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
          <p className="field-help chip-count">{draft.hobbies.length} selected</p>
        </>
      )}

      {step === STEP_SLEEP && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Sleep timings?
          </h1>
          <p className="step-sub">
            Choose one <RequiredMark /> — early birds and night owls can coexist if they know.
          </p>
          <div className="option-stack step-fields">
            {(Object.keys(SLEEP_LABELS) as SleepTiming[]).map((key) => (
              <OptionButton
                key={key}
                selected={draft.sleepTiming === key}
                onSelect={() => setDraft((d) => ({ ...d, sleepTiming: key }))}
              >
                {SLEEP_LABELS[key]}
              </OptionButton>
            ))}
          </div>
        </>
      )}

      {step === STEP_SMOKE_DRINK && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Smoke &amp; drink?
          </h1>
          <p className="step-sub">Honesty here saves awkward roommate talks later.</p>
          <div className="step-fields">
            <p className="group-label">
              Smoking <RequiredMark />
            </p>
            <div className="option-stack">
              {(Object.keys(SMOKING_LABELS) as Smoking[]).map((key) => (
                <OptionButton
                  key={key}
                  selected={draft.smoking === key}
                  onSelect={() => setDraft((d) => ({ ...d, smoking: key }))}
                >
                  {SMOKING_LABELS[key]}
                </OptionButton>
              ))}
            </div>
            <p className="group-label">
              Drinking <RequiredMark />
            </p>
            <div className="option-stack">
              {(Object.keys(DRINKING_LABELS) as Drinking[]).map((key) => (
                <OptionButton
                  key={key}
                  selected={draft.drinking === key}
                  onSelect={() => setDraft((d) => ({ ...d, drinking: key }))}
                >
                  {DRINKING_LABELS[key]}
                </OptionButton>
              ))}
            </div>
          </div>
        </>
      )}

      {step === STEP_FOOD && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Food preference
          </h1>
          <p className="step-sub">
            Pick one <RequiredMark /> — shared fridge diplomacy starts here.
          </p>
          <div className="option-stack step-fields">
            {(Object.keys(FOOD_LABELS) as FoodPreference[]).map((key) => (
              <OptionButton
                key={key}
                selected={draft.foodPreference === key}
                onSelect={() => setDraft((d) => ({ ...d, foodPreference: key }))}
              >
                {FOOD_LABELS[key]}
              </OptionButton>
            ))}
          </div>
        </>
      )}

      {step === STEP_HOME && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Home habits
          </h1>
          <p className="step-sub">Cleanliness and guests — the classic roommate chat.</p>
          <div className="step-fields">
            <p className="group-label">
              Cleanliness <RequiredMark />
            </p>
            <div className="option-stack">
              {(Object.keys(CLEANLINESS_LABELS) as Cleanliness[]).map((key) => (
                <OptionButton
                  key={key}
                  selected={draft.cleanliness === key}
                  onSelect={() => setDraft((d) => ({ ...d, cleanliness: key }))}
                >
                  {CLEANLINESS_LABELS[key]}
                </OptionButton>
              ))}
            </div>
            <p className="group-label">
              Guests &amp; parties <RequiredMark />
            </p>
            <div className="option-stack">
              {(Object.keys(GUESTS_LABELS) as GuestsComfort[]).map((key) => (
                <OptionButton
                  key={key}
                  selected={draft.guestsComfort === key}
                  onSelect={() => setDraft((d) => ({ ...d, guestsComfort: key }))}
                >
                  {GUESTS_LABELS[key]}
                </OptionButton>
              ))}
            </div>
          </div>
        </>
      )}

      {step === STEP_SEARCH && (
        <>
          <h1 className="step-title" tabIndex={-1}>
            Budget &amp; search
          </h1>
          <p className="step-sub">What you can spend each month.</p>
          <div className="step-fields">
            <div className="range-row">
              <div className="field">
                <label htmlFor="budgetMin">Budget min (₹)</label>
                <input
                  id="budgetMin"
                  type="number"
                  inputMode="numeric"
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
                  inputMode="numeric"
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
