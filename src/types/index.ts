export type SleepTiming = 'early_bird' | 'night_owl' | 'flexible'
export type Smoking = 'yes' | 'no' | 'occasionally' | 'outdoors_only'
export type Drinking = 'never' | 'socially' | 'regularly'
export type FoodPreference = 'veg' | 'non_veg' | 'eggetarian' | 'vegan' | 'no_preference'
export type Cleanliness = 'relaxed' | 'moderate' | 'neat_freak'
export type GuestsComfort = 'rarely' | 'sometimes' | 'often' | 'parties_ok'
export type LookingFor = 'room_in_flat' | 'seeking_flatmate'

export const HOBBY_OPTIONS = [
  'Cooking',
  'Gaming',
  'Reading',
  'Fitness',
  'Music',
  'Movies',
  'Hiking',
  'Photography',
  'Art',
  'Yoga',
  'Travel',
  'Board games',
  'Pets',
  'Gardening',
  'Tech',
  'Sports',
] as const

export type Hobby = (typeof HOBBY_OPTIONS)[number]

export interface Preferences {
  hobbies: Hobby[]
  sleepTiming: SleepTiming
  smoking: Smoking
  drinking: Drinking
  foodPreference: FoodPreference
  cleanliness: Cleanliness
  guestsComfort: GuestsComfort
  /** Null until the person chooses a role on the home screen. Changeable later. */
  lookingFor: LookingFor | null
  budgetMin: number
  budgetMax: number
}

export type Membership = 'free' | 'premium'

export const AVATAR_IDS = [
  'female-1',
  'female-2',
  'female-3',
  'female-4',
  'female-5',
  'female-6',
  'male-1',
  'male-2',
  'male-3',
  'male-4',
  'male-5',
  'male-6',
] as const

export type AvatarId = (typeof AVATAR_IDS)[number]

/** Old color-id presets from earlier saves, mapped onto a stable illustration. */
export const LEGACY_AVATAR_MAP: Record<string, AvatarId> = {
  sage: 'female-1',
  coral: 'female-2',
  teal: 'female-3',
  sand: 'female-4',
  indigo: 'male-1',
  rose: 'male-2',
  moss: 'male-3',
  slate: 'male-4',
}

export const AVATAR_LABELS: Record<AvatarId, string> = {
  'female-1': 'Illustrated avatar 1',
  'female-2': 'Illustrated avatar 2',
  'female-3': 'Illustrated avatar 3',
  'female-4': 'Illustrated avatar 4',
  'female-5': 'Illustrated avatar 5',
  'female-6': 'Illustrated avatar 6',
  'male-1': 'Illustrated avatar 7',
  'male-2': 'Illustrated avatar 8',
  'male-3': 'Illustrated avatar 9',
  'male-4': 'Illustrated avatar 10',
  'male-5': 'Illustrated avatar 11',
  'male-6': 'Illustrated avatar 12',
}

export const FLAT_SCENE_IDS = [
  'scene:living',
  'scene:kitchen',
  'scene:bedroom',
  'scene:balcony',
] as const

export type FlatSceneId = (typeof FLAT_SCENE_IDS)[number]

export interface UserProfile extends Preferences {
  id: string
  name: string
  age: number
  bio: string
  city: string
  photoGradient: string
  photoInitials: string
  /** Chosen illustration avatar, or null when the user has not picked one. */
  avatarId: AvatarId | null
  /** Validated image data URL, or null when an illustration or the neutral silhouette is used. */
  photoDataUrl: string | null
  /** Up to 3 flat photos (data URLs) or bundled scene ids for demo profiles. */
  flatPhotos: string[]
}

/** In-memory message record. At rest, body is AES-GCM ciphertext and metadata is encrypted separately. */
export interface EncryptedStoredMessage {
  id: string
  senderId: string
  createdAt: number
  ciphertext: string
  iv: string
}

export interface StoredConversation {
  matchId: string
  createdAt: number
  updatedAt: number
  /** Conversation AES-GCM key wrapped with the user master key (AES-KW). */
  wrappedKey: string
  messages: EncryptedStoredMessage[]
  /** How many mock flatmate replies have been sent in this thread. */
  mockReplyIndex: number
  lastReadAt: number
}

export interface DecryptedMessage {
  id: string
  senderId: string
  createdAt: number
  body: string
}

export interface ConversationView {
  matchId: string
  createdAt: number
  updatedAt: number
  messages: DecryptedMessage[]
  unreadCount: number
  lastMessagePreview: string | null
}

export interface AppState {
  profile: UserProfile | null
  onboardingComplete: boolean
  likes: string[]
  passes: string[]
  matches: string[]
  /** Mock profiles that "liked" the user — enables mutual matches */
  likedBy: string[]
  conversations: StoredConversation[]
  membership: Membership
  /** Local calendar day (YYYY-MM-DD) for the free-tier message counter. */
  chatDay: string
  chatSentToday: number
}

export const FREE_DAILY_MESSAGE_LIMIT = 12

export const SLEEP_LABELS: Record<SleepTiming, string> = {
  early_bird: 'Early bird',
  night_owl: 'Night owl',
  flexible: 'Flexible',
}

export const SMOKING_LABELS: Record<Smoking, string> = {
  yes: 'Yes',
  no: 'No',
  occasionally: 'Occasionally',
  outdoors_only: 'Outdoors only',
}

export const DRINKING_LABELS: Record<Drinking, string> = {
  never: 'Never',
  socially: 'Socially',
  regularly: 'Regularly',
}

export const FOOD_LABELS: Record<FoodPreference, string> = {
  veg: 'Vegetarian',
  non_veg: 'Non-veg',
  eggetarian: 'Eggetarian',
  vegan: 'Vegan',
  no_preference: 'No preference',
}

export const CLEANLINESS_LABELS: Record<Cleanliness, string> = {
  relaxed: 'Relaxed',
  moderate: 'Moderate',
  neat_freak: 'Neat freak',
}

export const GUESTS_LABELS: Record<GuestsComfort, string> = {
  rarely: 'Rarely',
  sometimes: 'Sometimes',
  often: 'Often',
  parties_ok: 'Parties OK',
}

export const LOOKING_FOR_LABELS: Record<LookingFor, string> = {
  room_in_flat: 'Looking for a flatmate',
  seeking_flatmate: 'Posting a flat',
}

export function oppositeRole(role: LookingFor): LookingFor {
  return role === 'room_in_flat' ? 'seeking_flatmate' : 'room_in_flat'
}
