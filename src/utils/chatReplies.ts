import type { UserProfile } from '../types'

/** Personality-aware canned replies for demo flatmates. */
export function getMockReplies(profile: UserProfile): string[] {
  const area = profile.city.split(',')[0]?.trim() || profile.city
  const hobby = profile.hobbies[0]?.toLowerCase()
  const hobbyLine = hobby
    ? `Also — ${hobby} buddy? We might get along well.`
    : 'Would love to compare lifestyle vibes.'

  return [
    `Hey! Nice to match — how's the search going around ${area}?`,
    hobbyLine,
  ]
}
