import type { AppState, StoredConversation } from '../types'
import { clearMasterKey } from './crypto'

const STORAGE_KEY = 'flatmatch_state_v1'

export const defaultState = (): AppState => ({
  profile: null,
  onboardingComplete: false,
  likes: [],
  passes: [],
  matches: [],
  likedBy: ['m1', 'm3', 'm5', 'm8', 'm10', 'm12'],
  conversations: [],
})

function normalizeConversations(
  value: unknown,
): StoredConversation[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is StoredConversation => {
    if (!item || typeof item !== 'object') return false
    const c = item as Partial<StoredConversation>
    return (
      typeof c.matchId === 'string' &&
      typeof c.wrappedKey === 'string' &&
      Array.isArray(c.messages)
    )
  }).map((c) => ({
    matchId: c.matchId,
    createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
    updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
    wrappedKey: c.wrappedKey,
    messages: c.messages,
    mockReplyIndex:
      typeof c.mockReplyIndex === 'number' ? c.mockReplyIndex : 0,
    lastReadAt: typeof c.lastReadAt === 'number' ? c.lastReadAt : 0,
  }))
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<AppState>
    const base = defaultState()
    return {
      ...base,
      ...parsed,
      conversations: normalizeConversations(parsed.conversations),
    }
  } catch {
    return defaultState()
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore quota errors
  }
}

export function clearState(): void {
  localStorage.removeItem(STORAGE_KEY)
  clearMasterKey()
}
