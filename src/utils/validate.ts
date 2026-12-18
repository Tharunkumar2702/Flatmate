import { MOCK_PROFILES } from '../data/mockProfiles'
import {
  AVATAR_IDS,
  FLAT_SCENE_IDS,
  HOBBY_OPTIONS,
  LEGACY_AVATAR_MAP,
  type AvatarId,
  type Cleanliness,
  type Drinking,
  type FlatSceneId,
  type FoodPreference,
  type GuestsComfort,
  type Hobby,
  type LookingFor,
  type Membership,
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
export const MAX_PHOTO_DATA_URL_LENGTH = 280_000
export const MAX_FLAT_PHOTOS = 3
const AVATAR_SET = new Set<string>(AVATAR_IDS)
const SCENE_SET = new Set<string>(FLAT_SCENE_IDS)
const PHOTO_DATA_URL =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/
export const DEFAULT_PHOTO_GRADIENT =
  'linear-gradient(145deg, #7eb8a2 0%, #3d7a6a 50%, #e07a5f 100%)'

export const MOCK_PROFILE_IDS = new Set(MOCK_PROFILES.map((p) => p.id))
export const LIVE_RELAY_ID = /^u_[a-z0-9-]{8,40}$/
export const CHAT_MESSAGE_ID = /^[A-Za-z0-9-]{8,80}$/
const CHAT_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/

export function isLiveRelayId(id: unknown): id is `u_${string}` {
  return typeof id === 'string' && LIVE_RELAY_ID.test(id)
}

export function isChatMessageId(id: unknown): id is string {
  return typeof id === 'string' && CHAT_MESSAGE_ID.test(id)
}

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

/** Keep stored initials as unused legacy data. Never derive them from a name. */
export function sanitizePhotoInitials(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()
}

/** Return a real chosen illustration id, or null when missing/invalid. */
export function sanitizeAvatarId(value: unknown): AvatarId | null {
  if (typeof value !== 'string') return null
  if (AVATAR_SET.has(value)) return value as AvatarId
  if (Object.hasOwn(LEGACY_AVATAR_MAP, value)) return LEGACY_AVATAR_MAP[value]
  return null
}

export function sanitizePhotoDataUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (value.length > MAX_PHOTO_DATA_URL_LENGTH) return null
  if (!PHOTO_DATA_URL.test(value)) return null
  return value
}

export function sanitizeFlatPhoto(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (SCENE_SET.has(value)) return value as FlatSceneId
  return sanitizePhotoDataUrl(value)
}

export function sanitizeFlatPhotos(
  value: unknown,
  lookingFor: LookingFor | null,
): string[] {
  if (lookingFor !== 'seeking_flatmate' || !Array.isArray(value)) return []
  const photos: string[] = []
  for (const item of value) {
    const photo = sanitizeFlatPhoto(item)
    if (!photo || photos.includes(photo)) continue
    photos.push(photo)
    if (photos.length >= MAX_FLAT_PHOTOS) break
  }
  return photos
}

export function sanitizeMembership(value: unknown): Membership {
  return value === 'premium' ? 'premium' : 'free'
}

export function todayKey(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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
    if (
      typeof item !== 'string' ||
      seen.has(item) ||
      (!MOCK_PROFILE_IDS.has(item) && !isLiveRelayId(item))
    ) {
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
  const lookingFor =
    value.lookingFor == null || value.lookingFor === ''
      ? null
      : value.lookingFor
  if (lookingFor !== null && !isOneOf(lookingFor, LOOKING_FOR_VALUES)) return null
  if (!isFiniteNumber(value.budgetMin) || !isFiniteNumber(value.budgetMax)) return null
  if (value.budgetMin <= 0 || value.budgetMax < value.budgetMin) return null
  if (value.budgetMin > MAX_BUDGET || value.budgetMax > MAX_BUDGET) return null

  return {
    id: sanitizeProfileId(value.id),
    name,
    age,
    bio,
    city,
    photoGradient: sanitizePhotoGradient(value.photoGradient),
    photoInitials: sanitizePhotoInitials(value.photoInitials),
    avatarId: sanitizeAvatarId(value.avatarId),
    photoDataUrl: sanitizePhotoDataUrl(value.photoDataUrl),
    flatPhotos: sanitizeFlatPhotos(value.flatPhotos, lookingFor),
    hobbies,
    sleepTiming: value.sleepTiming,
    smoking: value.smoking,
    drinking: value.drinking,
    foodPreference: value.foodPreference,
    cleanliness: value.cleanliness,
    guestsComfort: value.guestsComfort,
    lookingFor,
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

/** Trimmed chat body suitable for relay delivery, or null when invalid. */
export function parseChatMessage(body: unknown): string | null {
  if (typeof body !== 'string') return null
  const trimmed = body.trim()
  if (!trimmed || trimmed.length > MAX_CHAT_MESSAGE_LENGTH) return null
  if (CHAT_CONTROL_CHARS.test(trimmed)) return null
  return trimmed
}

function sanitizeProfileId(value: unknown): string {
  if (typeof value !== 'string') return 'me'
  const trimmed = value.trim()
  if (isLiveRelayId(trimmed) || MOCK_PROFILE_IDS.has(trimmed) || trimmed === 'me') {
    return trimmed
  }
  return trimmed ? trimmed.slice(0, 40) : 'me'
}

export function isSafeMatchId(id: unknown): id is string {
  return typeof id === 'string' && (MOCK_PROFILE_IDS.has(id) || isLiveRelayId(id))
}
