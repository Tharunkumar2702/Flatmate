import type {
  Cleanliness,
  Drinking,
  FoodPreference,
  GuestsComfort,
  LookingFor,
  Preferences,
  SleepTiming,
  Smoking,
} from '../types'

export type CompatibilityProfile = Preferences & {
  city?: string
  age?: number
}

const WEIGHTS = {
  hobbies: 0.18,
  location: 0.14,
  budget: 0.12,
  lookingFor: 0.1,
  smoking: 0.08,
  sleep: 0.07,
  cleanliness: 0.07,
  food: 0.06,
  guests: 0.06,
  pets: 0.05,
  drinking: 0.04,
  age: 0.03,
} as const

const METRO_ALIASES: Record<string, string> = {
  bengaluru: 'bangalore',
  bangalore: 'bangalore',
  bombay: 'mumbai',
  mumbai: 'mumbai',
  gurugram: 'gurgaon',
  gurgaon: 'gurgaon',
  delhi: 'delhi',
  'new delhi': 'delhi',
  hyderabad: 'hyderabad',
  pune: 'pune',
  kochi: 'kochi',
  cochin: 'kochi',
  chennai: 'chennai',
  madras: 'chennai',
  kolkata: 'kolkata',
  calcutta: 'kolkata',
  noida: 'noida',
}

const GUEST_ORDER: Record<GuestsComfort, number> = {
  rarely: 0,
  sometimes: 1,
  often: 2,
  parties_ok: 3,
}

function sleepScore(a: SleepTiming, b: SleepTiming): number {
  if (a === b) return 1
  if (a === 'flexible' || b === 'flexible') return 0.7
  return 0.25
}

function smokingScore(a: Smoking, b: Smoking): number {
  if (a === b) return 1
  const okPairs: [Smoking, Smoking][] = [
    ['no', 'outdoors_only'],
    ['outdoors_only', 'occasionally'],
    ['occasionally', 'yes'],
  ]
  const match = okPairs.some(
    ([x, y]) => (a === x && b === y) || (a === y && b === x),
  )
  if (match) return 0.55
  if (
    (a === 'no' && (b === 'yes' || b === 'occasionally')) ||
    (b === 'no' && (a === 'yes' || a === 'occasionally'))
  ) {
    return 0.15
  }
  return 0.4
}

function drinkingScore(a: Drinking, b: Drinking): number {
  if (a === b) return 1
  if (
    (a === 'never' && b === 'regularly') ||
    (b === 'never' && a === 'regularly')
  ) {
    return 0.2
  }
  return 0.6
}

function foodScore(a: FoodPreference, b: FoodPreference): number {
  if (a === b) return 1
  if (a === 'no_preference' || b === 'no_preference') return 0.85
  const plantBased = new Set<FoodPreference>(['veg', 'vegan', 'eggetarian'])
  if (plantBased.has(a) && plantBased.has(b)) return 0.7
  if (
    ((a === 'veg' || a === 'vegan') && b === 'non_veg') ||
    ((b === 'veg' || b === 'vegan') && a === 'non_veg')
  ) {
    return 0.35
  }
  return 0.5
}

function cleanlinessScore(a: Cleanliness, b: Cleanliness): number {
  if (a === b) return 1
  if (
    (a === 'neat_freak' && b === 'relaxed') ||
    (b === 'neat_freak' && a === 'relaxed')
  ) {
    return 0.2
  }
  return 0.65
}

function guestsScore(a: GuestsComfort, b: GuestsComfort): number {
  const diff = Math.abs(GUEST_ORDER[a] - GUEST_ORDER[b])
  if (diff === 0) return 1
  if (diff === 1) return 0.7
  if (diff === 2) return 0.4
  return 0.15
}

function lookingForScore(a: LookingFor | null, b: LookingFor | null): number {
  if (!a || !b) return 0
  return a === b ? 0 : 1
}

function budgetOverlap(a: Preferences, b: Preferences): number {
  const overlapMin = Math.max(a.budgetMin, b.budgetMin)
  const overlapMax = Math.min(a.budgetMax, b.budgetMax)
  if (overlapMax < overlapMin) {
    const gap = overlapMin - overlapMax
    const span = Math.max(a.budgetMax - a.budgetMin, b.budgetMax - b.budgetMin, 1)
    return Math.max(0, 1 - gap / span)
  }
  const overlap = overlapMax - overlapMin
  const union =
    Math.max(a.budgetMax, b.budgetMax) - Math.min(a.budgetMin, b.budgetMin)
  return union === 0 ? 1 : Math.min(1, overlap / union + 0.25)
}

function interestTags(hobbies: string[]): string[] {
  return hobbies.filter((hobby) => hobby !== 'Pets')
}

function hobbyScore(a: string[], b: string[]): number {
  const left = interestTags(a)
  const right = interestTags(b)
  if (left.length === 0 && right.length === 0) return 0.55
  if (left.length === 0 || right.length === 0) return 0.35
  const setB = new Set(right)
  const overlap = left.filter((hobby) => setB.has(hobby)).length
  const union = new Set([...left, ...right]).size
  return union === 0 ? 0.55 : overlap / union
}

function petsScore(a: string[], b: string[]): number {
  const left = a.includes('Pets')
  const right = b.includes('Pets')
  return left === right ? 1 : 0.4
}

function normalizeCityText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[—–]/g, ' ')
    .replace(/[^a-z0-9,\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function metroName(value: string): string {
  const normalized = normalizeCityText(value)
  if (METRO_ALIASES[normalized]) return METRO_ALIASES[normalized]
  for (const [alias, metro] of Object.entries(METRO_ALIASES)) {
    if (normalized === alias || normalized.includes(alias)) return metro
  }
  const parts = normalized.split(',').map((part) => part.trim()).filter(Boolean)
  return parts[parts.length - 1] ?? normalized
}

function areaName(value: string): string {
  const normalized = normalizeCityText(value)
  const parts = normalized.split(',').map((part) => part.trim()).filter(Boolean)
  if (parts.length > 1) return parts[0]
  return normalized
}

function locationScore(a?: string, b?: string): number {
  if (!a?.trim() || !b?.trim()) return 0.4
  const left = normalizeCityText(a)
  const right = normalizeCityText(b)
  if (left === right) return 1
  const leftMetro = metroName(a)
  const rightMetro = metroName(b)
  if (leftMetro && leftMetro === rightMetro) {
    return areaName(a) === areaName(b) ? 0.92 : 0.74
  }
  return 0.12
}

function ageScore(a?: number, b?: number): number {
  if (
    typeof a !== 'number' ||
    typeof b !== 'number' ||
    !Number.isFinite(a) ||
    !Number.isFinite(b)
  ) {
    return 0.6
  }
  const diff = Math.abs(a - b)
  if (diff <= 2) return 1
  if (diff <= 5) return 0.75
  if (diff <= 8) return 0.5
  return 0.3
}

/** Deterministic 0–100 compatibility from shared profile features. Symmetric for a pair. */
export function calculateCompatibility(
  user: CompatibilityProfile,
  other: CompatibilityProfile,
): number {
  const raw =
    hobbyScore(user.hobbies, other.hobbies) * WEIGHTS.hobbies +
    locationScore(user.city, other.city) * WEIGHTS.location +
    budgetOverlap(user, other) * WEIGHTS.budget +
    lookingForScore(user.lookingFor, other.lookingFor) * WEIGHTS.lookingFor +
    smokingScore(user.smoking, other.smoking) * WEIGHTS.smoking +
    sleepScore(user.sleepTiming, other.sleepTiming) * WEIGHTS.sleep +
    cleanlinessScore(user.cleanliness, other.cleanliness) * WEIGHTS.cleanliness +
    foodScore(user.foodPreference, other.foodPreference) * WEIGHTS.food +
    guestsScore(user.guestsComfort, other.guestsComfort) * WEIGHTS.guests +
    petsScore(user.hobbies, other.hobbies) * WEIGHTS.pets +
    drinkingScore(user.drinking, other.drinking) * WEIGHTS.drinking +
    ageScore(user.age, other.age) * WEIGHTS.age

  return Math.round(Math.min(100, Math.max(0, raw * 100)))
}

export function formatBudget(min: number, max: number): string {
  const fmt = (n: number) =>
    n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${n}`
  return `${fmt(min)}–${fmt(max)}`
}
