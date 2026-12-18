import { MOCK_PROFILES } from '../data/mockProfiles'
import {
  HOBBY_OPTIONS,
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
import type { EncryptedPayload } from './crypto'

export const MAX_CHAT_MESSAGE_LENGTH = 2000
export const MAX_NAME_LENGTH = 40
export const MAX_CITY_LENGTH = 80
export const MAX_BIO_LENGTH = 500
export const MAX_BUDGET = 10_000_000
export const DEFAULT_PHOTO_GRADIENT =
  'linear-gradient(145deg, #7eb8a2 0%, #3d7a6a 50%, #e07a5f 100%)'

export const MOCK_PROFILE_IDS = new Set(MOCK_PROFILES.map((p) => p.id))

const SLEEP_VALUES: readonly SleepTiming[] = ['early_bird', 'night_owl', 'flexible']
const SMOKING_VALUES: readonly Smoking[] = ['yes', 'no', 'occasionally', 'outdoors_only']
const DRINKING_VALUES: readonly Drinking[] = ['never', 'socially', 'regularly']
const FOOD_VALUES: readonly FoodPreference[] = [
  'veg',
  'non_veg',
  'eggetarian',
  'vegan',
  'no_preference',
]
const CLEANLINESS_VALUES: readonly Cleanliness[] = ['relaxed', 'moderate', 'neat_freak']
const GUESTS_VALUES: readonly GuestsComfort[] = [
  'rarely',
  'sometimes',
  'often',
  'parties_ok',
]
const LOOKING_FOR_VALUES: readonly LookingFor[] = ['room_in_flat', 'seeking_flatmate']
const HOBBY_SET = new Set<string>(HOBBY_OPTIONS)

const HEX_COLOR = '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})'
const RGB_COLOR =
  'rgba?\\(\\s*(?:\\d{1,3})\\s*,\\s*(?:\\d{1,3})\\s*,\\s*(?:\\d{1,3})(?:\\s*,\\s*(?:0|1|0?\\.\\d+))?\\s*\\)'
const COLOR = `(?:${HEX_COLOR}|${RGB_COLOR})`
const STOP = `${COLOR}(?:\\s+\\d{1,3}(?:\\.\\d+)?%)?`
const SAFE_GRADIENT = new RegExp(
  `^linear-gradient\\(\\s*\\d{1,3}(?:\\.\\d+)?deg\\s*,\\s*${STOP}(?:\\s*,\\s*${STOP})+\\s*\\)$`,
)

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** Allow only linear-gradient values with hex/rgb color stops. */
export function sanitizePhotoGradient(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_PHOTO_GRADIENT
  const trimmed = value.trim()
  if (!SAFE_GRADIENT.test(trimmed)) return DEFAULT_PHOTO_GRADIENT
  return trimmed
}

export function sanitizePhotoInitials(value: unknown, fallbackName = ''): string {
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()
    if (cleaned.length >= 1) return cleaned
  }
  const parts = fallbackName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'FM'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase()
}

export function parseEncryptedPayload(value: unknown): EncryptedPayload | null {
  if (!isRecord(value)) return null
  if (typeof value.ciphertext !== 'string' || typeof value.iv !== 'string') return null
  if (!value.ciphertext || !value.iv) return null
  return { ciphertext: value.ciphertext, iv: value.iv }
}

export function parseIdList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const ids: string[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string' || !MOCK_PROFILE_IDS.has(item) || seen.has(item)) {
      continue
    }
    seen.add(item)
    ids.push(item)
  }
  return ids
}

function parseHobbies(value: unknown): Hobby[] | null {
  if (!Array.isArray(value)) return null
  const hobbies: Hobby[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string' || !HOBBY_SET.has(item) || seen.has(item)) continue
    seen.add(item)
    hobbies.push(item as Hobby)
  }
  if (hobbies.length < 2 || hobbies.length > 8) return null
  return hobbies
}

export function parseUserProfile(value: unknown): UserProfile | null {
  if (!isRecord(value)) return null

  const name = typeof value.name === 'string' ? value.name.trim() : ''
  const city = typeof value.city === 'string' ? value.city.trim() : ''
  const bio = typeof value.bio === 'string' ? value.bio.trim() : ''
  const age = value.age
  const hobbies = parseHobbies(value.hobbies)

  if (name.length < 2 || name.length > MAX_NAME_LENGTH) return null
  if (city.length < 2 || city.length > MAX_CITY_LENGTH) return null
  if (bio.length < 20 || bio.length > MAX_BIO_LENGTH) return null
  if (!isFiniteNumber(age) || age < 18 || age > 80 || !Number.isInteger(age)) return null
  if (!hobbies) return null
  if (!isOneOf(value.sleepTiming, SLEEP_VALUES)) return null
  if (!isOneOf(value.smoking, SMOKING_VALUES)) return null
  if (!isOneOf(value.drinking, DRINKING_VALUES)) return null
  if (!isOneOf(value.foodPreference, FOOD_VALUES)) return null
  if (!isOneOf(value.cleanliness, CLEANLINESS_VALUES)) return null
  if (!isOneOf(value.guestsComfort, GUESTS_VALUES)) return null
  if (!isOneOf(value.lookingFor, LOOKING_FOR_VALUES)) return null
  if (!isFiniteNumber(value.budgetMin) || !isFiniteNumber(value.budgetMax)) return null
  if (value.budgetMin <= 0 || value.budgetMax < value.budgetMin) return null
  if (value.budgetMin > MAX_BUDGET || value.budgetMax > MAX_BUDGET) return null

  return {
    id: typeof value.id === 'string' && value.id.trim() ? value.id.trim().slice(0, 40) : 'me',
    name,
    age,
    bio,
    city,
    photoGradient: sanitizePhotoGradient(value.photoGradient),
    photoInitials: sanitizePhotoInitials(value.photoInitials, name),
    hobbies,
    sleepTiming: value.sleepTiming,
    smoking: value.smoking,
    drinking: value.drinking,
    foodPreference: value.foodPreference,
    cleanliness: value.cleanliness,
    guestsComfort: value.guestsComfort,
    lookingFor: value.lookingFor,
    budgetMin: value.budgetMin,
    budgetMax: value.budgetMax,
  }
}

export function profileSaveError(profile: UserProfile): string | null {
  const parsed = parseUserProfile(profile)
  if (!parsed) {
    return 'Please check name, age, city, bio, hobbies, lifestyle, and budget before saving.'
  }
  return null
}

export function clampChatMessage(body: string): string {
  return body.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH)
}

export function isSafeMatchId(id: unknown): id is string {
  return typeof id === 'string' && MOCK_PROFILE_IDS.has(id)
}
