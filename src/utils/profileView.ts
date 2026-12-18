import type { IconName } from '../components/Icon'
import {
  CLEANLINESS_LABELS,
  DRINKING_LABELS,
  FOOD_LABELS,
  GUESTS_LABELS,
  SLEEP_LABELS,
  SMOKING_LABELS,
  type Smoking,
  type UserProfile,
} from '../types'
import { formatBudget } from './compatibility'
import { sanitizeFlatPhoto } from './validate'

export function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

export function asCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function flatPhotoList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => sanitizeFlatPhoto(item) !== null)
}

export function hobbyList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (item): item is string => typeof item === 'string' && item.trim().length > 0,
  )
}

export function scoreOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0
}

function pick<T extends string>(labels: Record<T, string>, value: unknown): string | null {
  return typeof value === 'string' && value in labels ? labels[value as T] : null
}

const SMOKING_SHORT: Record<Smoking, string> = {
  yes: 'Smokes',
  no: 'Non-smoker',
  occasionally: 'Smokes occasionally',
  outdoors_only: 'Smokes outdoors only',
}

function sleepIcon(value: unknown): IconName {
  if (value === 'early_bird') return 'sun'
  if (value === 'night_owl') return 'moon'
  return 'clock'
}

export interface Fact {
  icon: IconName
  label: string
  value: string
}

function budgetText(profile: UserProfile): string | null {
  const min = asCount(profile.budgetMin)
  const max = asCount(profile.budgetMax)
  return min != null && max != null ? `${formatBudget(min, max)} / mo` : null
}

/** The four facts that fit on a swipe card. */
export function cardFacts(profile: UserProfile): Fact[] {
  const facts: Array<Fact | null> = [
    withValue('wallet', 'Budget', budgetText(profile)),
    withValue(sleepIcon(profile.sleepTiming), 'Sleep', pick(SLEEP_LABELS, profile.sleepTiming)),
    withValue('utensils', 'Food', pick(FOOD_LABELS, profile.foodPreference)),
    withValue('smoke', 'Smoking', pick(SMOKING_SHORT, profile.smoking)),
  ]
  return facts.filter((fact): fact is Fact => fact !== null)
}

/** Every lifestyle answer, for the details sheet. */
export function lifestyleFacts(profile: UserProfile): Fact[] {
  const facts: Array<Fact | null> = [
    withValue('wallet', 'Budget', budgetText(profile)),
    withValue(sleepIcon(profile.sleepTiming), 'Sleep', pick(SLEEP_LABELS, profile.sleepTiming)),
    withValue('smoke', 'Smoking', pick(SMOKING_LABELS, profile.smoking)),
    withValue('glass', 'Drinking', pick(DRINKING_LABELS, profile.drinking)),
    withValue('utensils', 'Food', pick(FOOD_LABELS, profile.foodPreference)),
    withValue('sparkle', 'Cleanliness', pick(CLEANLINESS_LABELS, profile.cleanliness)),
    withValue('users', 'Guests', pick(GUESTS_LABELS, profile.guestsComfort)),
  ]
  return facts.filter((fact): fact is Fact => fact !== null)
}

function withValue(icon: IconName, label: string, value: string | null): Fact | null {
  return value ? { icon, label, value } : null
}
