import type { AvatarId } from '../types'
import { sanitizeAvatarId } from './validate'

export const NEUTRAL_AVATAR_SRC = '/avatars/neutral.svg'

/** Public URL for a chosen illustration, or the neutral silhouette. */
export function avatarImageSrc(value: unknown): string {
  const id = sanitizeAvatarId(value)
  return id ? illustrationSrc(id) : NEUTRAL_AVATAR_SRC
}

export function illustrationSrc(id: AvatarId): string {
  return `/avatars/${id}.svg`
}
