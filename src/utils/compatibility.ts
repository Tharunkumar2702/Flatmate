import type {
  Cleanliness,
  Drinking,
  FoodPreference,
  Preferences,
  SleepTiming,
  Smoking,
} from '../types'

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

function hobbyScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0.4
  const setB = new Set(b)
  const overlap = a.filter((h) => setB.has(h)).length
  const union = new Set([...a, ...b]).size
  return overlap / union
}

/** Returns 0–100 compatibility percentage */
export function calculateCompatibility(
  user: Preferences,
  other: Preferences,
): number {
  const weights = {
    hobbies: 0.22,
    sleep: 0.14,
    smoking: 0.14,
    drinking: 0.12,
    food: 0.12,
    cleanliness: 0.14,
    budget: 0.12,
  }

  const raw =
    hobbyScore(user.hobbies, other.hobbies) * weights.hobbies +
    sleepScore(user.sleepTiming, other.sleepTiming) * weights.sleep +
    smokingScore(user.smoking, other.smoking) * weights.smoking +
    drinkingScore(user.drinking, other.drinking) * weights.drinking +
    foodScore(user.foodPreference, other.foodPreference) * weights.food +
    cleanlinessScore(user.cleanliness, other.cleanliness) * weights.cleanliness +
    budgetOverlap(user, other) * weights.budget

  return Math.round(Math.min(99, Math.max(42, raw * 100)))
}

export function formatBudget(min: number, max: number): string {
  const fmt = (n: number) =>
    n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${n}`
  return `${fmt(min)}–${fmt(max)}`
}
