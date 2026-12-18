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
  lookingFor: LookingFor
  budgetMin: number
  budgetMax: number
}

export interface UserProfile extends Preferences {
  id: string
  name: string
  age: number
  bio: string
  city: string
  photoGradient: string
  photoInitials: string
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
}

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
  room_in_flat: 'Looking for a room',
  seeking_flatmate: 'Seeking a flatmate',
}
