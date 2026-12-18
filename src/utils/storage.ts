import { MOCK_PROFILES } from '../data/mockProfiles'
import type {
  AppState,
  EncryptedStoredMessage,
  Membership,
  StoredConversation,
  UserProfile,
} from '../types'
import {
  activityAad,
  conversationMetaAad,
  decryptText,
  decryptTextLegacy,
  encryptText,
  generateConversationKey,
  messageAad,
  profileAad,
  unwrapConversationKey,
  wrapConversationKey,
  type EncryptedPayload,
} from './crypto'
import { clearLocalAccount } from './auth'
import { clearMasterKey } from './keyStore'
import {
  clearPlaintextQuarantine,
  hasQuarantinedVaultData,
  QuarantineError,
  readQuarantinedRecords,
  sealStorageRecord,
  STORAGE_KEY_V1,
  STORAGE_KEY_V2,
  STORAGE_KEY_V3 as STORAGE_KEY,
} from './quarantine'
import {
  isSafeMatchId,
  parseEncryptedPayload,
  parseIdList,
  parseUserProfile,
  sanitizeMembership,
} from './validate'

export class PersistError extends Error {
  constructor(message = 'Could not save encrypted data on this device.') {
    super(message)
    this.name = 'PersistError'
  }
}

export class HydrateError extends Error {
  constructor(
    message = 'Could not decrypt saved data. Reset app data if this keeps happening.',
  ) {
    super(message)
    this.name = 'HydrateError'
  }
}

interface EncryptedBlob extends EncryptedPayload {
  wrappedKey: string
}

interface PersistedConversationV2 {
  wrappedKey: string
  meta: EncryptedPayload
  messages: EncryptedPayload[]
}

interface ActivityRecord {
  likes: string[]
  passes: string[]
  matches: string[]
  likedBy: string[]
  onboardingComplete: boolean
  membership: Membership
  chatDay: string
  chatSentToday: number
}

interface PersistedStateV2 {
  v: 2
  profile: EncryptedBlob | null
  onboardingComplete: boolean
  likes: string[]
  passes: string[]
  matches: string[]
  likedBy: string[]
  membership: Membership
  chatDay: string
  chatSentToday: number
  conversations: PersistedConversationV2[]
}

interface PersistedStateV3 {
  v: 3
  profile: EncryptedBlob | null
  onboardingComplete: boolean
  activity: EncryptedBlob | null
  conversations: PersistedConversationV2[]
}

interface ConversationMeta {
  matchId: string
  createdAt: number
  updatedAt: number
  mockReplyIndex: number
  lastReadAt: number
  messages: Array<{ id: string; senderId: string; createdAt: number }>
}

export const defaultState = (): AppState => ({
  profile: null,
  onboardingComplete: false,
  likes: [],
  passes: [],
  matches: [],
  likedBy: ['m1', 'm3', 'm5', 'm8', 'm10', 'm12'],
  conversations: [],
  membership: 'free',
  chatDay: '',
  chatSentToday: 0,
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function pickKnownMessageFields(value: unknown): EncryptedStoredMessage | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== 'string' || !value.id) return null
  if (typeof value.senderId !== 'string' || !value.senderId) return null
  if (!isFiniteNumber(value.createdAt)) return null
  if (typeof value.ciphertext !== 'string' || !value.ciphertext) return null
  if (typeof value.iv !== 'string' || !value.iv) return null
  return {
    id: value.id,
    senderId: value.senderId,
    createdAt: value.createdAt,
    ciphertext: value.ciphertext,
    iv: value.iv,
  }
}

function sanitizeActivity(parsed: Record<string, unknown>): ActivityRecord {
  const base = defaultState()
  const likes = parseIdList(parsed.likes) ?? []
  const passesRaw = parseIdList(parsed.passes) ?? []
  const likedBy = Array.isArray(parsed.likedBy)
    ? (parseIdList(parsed.likedBy) ?? [])
    : base.likedBy
  const likeSet = new Set(likes)
  const likedBySet = new Set(likedBy)
  const matches = (parseIdList(parsed.matches) ?? []).filter(
    (id) => likeSet.has(id) && likedBySet.has(id),
  )
  const passes = passesRaw.filter((id) => !likeSet.has(id))

  return {
    onboardingComplete: parsed.onboardingComplete === true,
    likes,
    passes,
    matches,
    likedBy,
    membership: sanitizeMembership(parsed.membership),
    chatDay: sanitizeChatDay(parsed.chatDay),
    chatSentToday: sanitizeChatSentToday(parsed.chatSentToday),
  }
}

function sanitizeChatDay(value: unknown): string {
  if (typeof value !== 'string') return ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  return value
}

function sanitizeChatSentToday(value: unknown): number {
  if (!isFiniteNumber(value) || value < 0) return 0
  return Math.floor(value)
}

function parseEncryptedBlob(value: unknown): EncryptedBlob | null {
  if (!isRecord(value)) return null
  if (typeof value.wrappedKey !== 'string' || !value.wrappedKey) return null
  const payload = parseEncryptedPayload(value)
  if (!payload) return null
  return { wrappedKey: value.wrappedKey, ...payload }
}

function parsePersistedConversationV2(value: unknown): PersistedConversationV2 | null {
  if (!isRecord(value)) return null
  if (typeof value.wrappedKey !== 'string' || !value.wrappedKey) return null
  const meta = parseEncryptedPayload(value.meta)
  if (!meta) return null
  if (!Array.isArray(value.messages)) return null
  const messages: EncryptedPayload[] = []
  for (const item of value.messages) {
    const payload = parseEncryptedPayload(item)
    if (!payload) return null
    messages.push(payload)
  }
  return { wrappedKey: value.wrappedKey, meta, messages }
}

function parseConversationMeta(value: unknown): ConversationMeta | null {
  if (!isRecord(value)) return null
  if (!isSafeMatchId(value.matchId)) return null
  if (!isFiniteNumber(value.createdAt) || !isFiniteNumber(value.updatedAt)) return null
  if (!isFiniteNumber(value.mockReplyIndex) || value.mockReplyIndex < 0) return null
  if (!isFiniteNumber(value.lastReadAt)) return null
  if (!Array.isArray(value.messages)) return null

  const messages: ConversationMeta['messages'] = []
  for (const item of value.messages) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || !item.id) return null
    if (typeof item.senderId !== 'string' || !item.senderId) return null
    if (!isFiniteNumber(item.createdAt)) return null
    messages.push({
      id: item.id,
      senderId: item.senderId,
      createdAt: item.createdAt,
    })
  }

  return {
    matchId: value.matchId,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    mockReplyIndex: Math.floor(value.mockReplyIndex),
    lastReadAt: value.lastReadAt,
    messages,
  }
}

async function encryptJsonBlob(
  masterKey: CryptoKey,
  value: unknown,
  aad: Uint8Array<ArrayBuffer>,
): Promise<EncryptedBlob> {
  const dataKey = await generateConversationKey()
  const wrappedKey = await wrapConversationKey(masterKey, dataKey)
  const payload = await encryptText(dataKey, JSON.stringify(value), aad)
  return { wrappedKey, ...payload }
}

async function decryptJsonBlob(
  masterKey: CryptoKey,
  blob: EncryptedBlob,
  aad: Uint8Array<ArrayBuffer>,
): Promise<unknown> {
  const dataKey = await unwrapConversationKey(masterKey, blob.wrappedKey)
  const json = await decryptText(
    dataKey,
    { ciphertext: blob.ciphertext, iv: blob.iv },
    aad,
  )
  return JSON.parse(json) as unknown
}

async function encryptProfile(
  masterKey: CryptoKey,
  profile: UserProfile,
): Promise<EncryptedBlob> {
  return encryptJsonBlob(masterKey, profile, profileAad())
}

async function decryptProfile(
  masterKey: CryptoKey,
  blob: EncryptedBlob,
): Promise<UserProfile | null> {
  try {
    return parseUserProfile(await decryptJsonBlob(masterKey, blob, profileAad()))
  } catch {
    return null
  }
}

async function encryptActivity(
  masterKey: CryptoKey,
  activity: ActivityRecord,
): Promise<EncryptedBlob> {
  return encryptJsonBlob(masterKey, activity, activityAad())
}

async function decryptActivity(
  masterKey: CryptoKey,
  blob: EncryptedBlob,
  fallbackOnboardingComplete: boolean,
): Promise<ActivityRecord> {
  const parsed = await decryptJsonBlob(masterKey, blob, activityAad())
  if (!isRecord(parsed)) {
    throw new HydrateError('Saved match activity could not be decrypted.')
  }
  const activity = sanitizeActivity({
    onboardingComplete:
      parsed.onboardingComplete === true ||
      (parsed.onboardingComplete === undefined && fallbackOnboardingComplete),
    likes: parsed.likes,
    passes: parsed.passes,
    matches: parsed.matches,
    likedBy: parsed.likedBy,
    membership: parsed.membership,
    chatDay: parsed.chatDay,
    chatSentToday: parsed.chatSentToday,
  })
  return activity
}

async function encryptConversation(
  masterKey: CryptoKey,
  conversation: StoredConversation,
  unwrapMaster: CryptoKey = masterKey,
): Promise<PersistedConversationV2> {
  if (!isSafeMatchId(conversation.matchId)) {
    throw new PersistError('Could not save a conversation with an invalid match.')
  }
  const convoKey = await unwrapConversationKey(unwrapMaster, conversation.wrappedKey)
  const rewrappedKey =
    unwrapMaster === masterKey
      ? conversation.wrappedKey
      : await wrapConversationKey(masterKey, convoKey)
  const knownMessages = conversation.messages
    .map((msg) => pickKnownMessageFields(msg))
    .filter((msg): msg is EncryptedStoredMessage => msg !== null)

  const meta: ConversationMeta = {
    matchId: conversation.matchId,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    mockReplyIndex: conversation.mockReplyIndex,
    lastReadAt: conversation.lastReadAt,
    messages: knownMessages.map((msg) => ({
      id: msg.id,
      senderId: msg.senderId,
      createdAt: msg.createdAt,
    })),
  }
  const encryptedMeta = await encryptText(
    convoKey,
    JSON.stringify(meta),
    conversationMetaAad(rewrappedKey),
  )
  return {
    wrappedKey: rewrappedKey,
    meta: encryptedMeta,
    messages: knownMessages.map((msg) => ({
      ciphertext: msg.ciphertext,
      iv: msg.iv,
    })),
  }
}

async function decryptConversationRecord(
  masterKey: CryptoKey,
  stored: PersistedConversationV2,
): Promise<StoredConversation | null> {
  try {
    const convoKey = await unwrapConversationKey(masterKey, stored.wrappedKey)
    const metaJson = await decryptText(
      convoKey,
      stored.meta,
      conversationMetaAad(stored.wrappedKey),
    )
    const meta = parseConversationMeta(JSON.parse(metaJson) as unknown)
    if (!meta || meta.messages.length !== stored.messages.length) return null

    const messages: EncryptedStoredMessage[] = meta.messages.map((info, index) => {
      const payload = stored.messages[index]!
      return {
        id: info.id,
        senderId: info.senderId,
        createdAt: info.createdAt,
        ciphertext: payload.ciphertext,
        iv: payload.iv,
      }
    })

    return {
      matchId: meta.matchId,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
      wrappedKey: stored.wrappedKey,
      messages,
      mockReplyIndex: meta.mockReplyIndex,
      lastReadAt: meta.lastReadAt,
    }
  } catch {
    return null
  }
}

function parseConversationList(value: unknown): PersistedConversationV2[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw new HydrateError('Saved conversations are unreadable.')
  }
  const conversations: PersistedConversationV2[] = []
  for (const item of value) {
    const convo = parsePersistedConversationV2(item)
    if (!convo) {
      throw new HydrateError('Saved conversations are unreadable.')
    }
    conversations.push(convo)
  }
  return conversations
}

function parseV2Envelope(parsed: unknown): PersistedStateV2 | null {
  if (!isRecord(parsed) || parsed.v !== 2) return null
  const activity = sanitizeActivity(parsed)
  let profile: EncryptedBlob | null = null
  if (parsed.profile !== null && parsed.profile !== undefined) {
    profile = parseEncryptedBlob(parsed.profile)
    if (!profile) {
      throw new HydrateError('Saved profile data is unreadable.')
    }
  }

  return {
    v: 2,
    profile,
    ...activity,
    conversations: parseConversationList(parsed.conversations),
  }
}

function parseV3Envelope(parsed: unknown): PersistedStateV3 | null {
  if (!isRecord(parsed) || parsed.v !== 3) return null
  let profile: EncryptedBlob | null = null
  if (parsed.profile !== null && parsed.profile !== undefined) {
    profile = parseEncryptedBlob(parsed.profile)
    if (!profile) {
      throw new HydrateError('Saved profile data is unreadable.')
    }
  }

  let activity: EncryptedBlob | null = null
  if (parsed.activity !== null && parsed.activity !== undefined) {
    activity = parseEncryptedBlob(parsed.activity)
    if (!activity) {
      throw new HydrateError('Saved match activity is unreadable.')
    }
  }

  return {
    v: 3,
    profile,
    onboardingComplete: parsed.onboardingComplete === true,
    activity,
    conversations: parseConversationList(parsed.conversations),
  }
}

function normalizeV1Conversations(value: unknown): Array<{
  matchId: string
  createdAt: number
  updatedAt: number
  wrappedKey: string
  messages: EncryptedStoredMessage[]
  mockReplyIndex: number
  lastReadAt: number
}> {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw new HydrateError('Saved conversations are unreadable.')
  }
  const result: ReturnType<typeof normalizeV1Conversations> = []
  for (const item of value) {
    if (!isRecord(item)) {
      throw new HydrateError('Saved conversations are unreadable.')
    }
    if (!isSafeMatchId(item.matchId)) {
      throw new HydrateError('Saved conversations are unreadable.')
    }
    if (typeof item.wrappedKey !== 'string' || !item.wrappedKey) {
      throw new HydrateError('Saved conversations are unreadable.')
    }
    if (!Array.isArray(item.messages)) {
      throw new HydrateError('Saved conversations are unreadable.')
    }
    const messages: EncryptedStoredMessage[] = []
    for (const rawMsg of item.messages) {
      const msg = pickKnownMessageFields(rawMsg)
      if (!msg) {
        throw new HydrateError('Saved conversations are unreadable.')
      }
      messages.push(msg)
    }
    result.push({
      matchId: item.matchId,
      createdAt: isFiniteNumber(item.createdAt) ? item.createdAt : Date.now(),
      updatedAt: isFiniteNumber(item.updatedAt) ? item.updatedAt : Date.now(),
      wrappedKey: item.wrappedKey,
      messages,
      mockReplyIndex: isFiniteNumber(item.mockReplyIndex)
        ? Math.max(0, Math.floor(item.mockReplyIndex))
        : 0,
      lastReadAt: isFiniteNumber(item.lastReadAt) ? item.lastReadAt : 0,
    })
  }
  return result
}

async function migrateV1Conversation(
  masterKey: CryptoKey,
  stored: ReturnType<typeof normalizeV1Conversations>[number],
): Promise<StoredConversation | null> {
  try {
    const convoKey = await unwrapConversationKey(masterKey, stored.wrappedKey)
    const messages: EncryptedStoredMessage[] = []
    for (const msg of stored.messages) {
      try {
        const body = await decryptTextLegacy(convoKey, {
          ciphertext: msg.ciphertext,
          iv: msg.iv,
        })
        const resealed = await encryptText(
          convoKey,
          body,
          messageAad(stored.matchId, msg.id, msg.senderId),
        )
        messages.push({
          id: msg.id,
          senderId: msg.senderId,
          createdAt: msg.createdAt,
          ciphertext: resealed.ciphertext,
          iv: resealed.iv,
        })
      } catch {
        // Drop messages that cannot be migrated cleanly.
      }
    }
    return {
      matchId: stored.matchId,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
      wrappedKey: stored.wrappedKey,
      messages,
      mockReplyIndex: stored.mockReplyIndex,
      lastReadAt: stored.lastReadAt,
    }
  } catch {
    return null
  }
}

async function migrateV1State(
  masterKey: CryptoKey,
  parsed: Record<string, unknown>,
): Promise<AppState> {
  const activity = sanitizeActivity(parsed)
  if (parsed.profile !== null && parsed.profile !== undefined) {
    const profile = parseUserProfile(parsed.profile)
    if (!profile) {
      throw new HydrateError('Saved profile data is unreadable.')
    }
    const matchSet = new Set(activity.matches)
    const conversations: StoredConversation[] = []
    for (const stored of normalizeV1Conversations(parsed.conversations)) {
      if (!matchSet.has(stored.matchId)) continue
      if (!MOCK_PROFILES.some((p) => p.id === stored.matchId)) continue
      const migrated = await migrateV1Conversation(masterKey, stored)
      if (!migrated) {
        throw new HydrateError('Saved chat data could not be decrypted.')
      }
      conversations.push(migrated)
    }
    return {
      profile,
      ...activity,
      conversations,
    }
  }

  const matchSet = new Set(activity.matches)
  const conversations: StoredConversation[] = []
  for (const stored of normalizeV1Conversations(parsed.conversations)) {
    if (!matchSet.has(stored.matchId)) continue
    if (!MOCK_PROFILES.some((p) => p.id === stored.matchId)) continue
    const migrated = await migrateV1Conversation(masterKey, stored)
    if (!migrated) {
      throw new HydrateError('Saved chat data could not be decrypted.')
    }
    conversations.push(migrated)
  }

  return {
    profile: null,
    ...activity,
    conversations,
  }
}

async function hydrateConversations(
  masterKey: CryptoKey,
  storedList: PersistedConversationV2[],
  matches: string[],
): Promise<StoredConversation[]> {
  const matchSet = new Set(matches)
  const conversations: StoredConversation[] = []
  for (const stored of storedList) {
    const decrypted = await decryptConversationRecord(masterKey, stored)
    if (!decrypted) {
      throw new HydrateError('Saved chat data could not be decrypted.')
    }
    if (!matchSet.has(decrypted.matchId)) continue
    conversations.push(decrypted)
  }
  return conversations
}

async function hydrateV2(
  masterKey: CryptoKey,
  envelope: PersistedStateV2,
): Promise<AppState> {
  if (envelope.profile) {
    const profile = await decryptProfile(masterKey, envelope.profile)
    if (!profile) {
      throw new HydrateError('Saved profile data could not be decrypted.')
    }
    return {
      profile,
      onboardingComplete: envelope.onboardingComplete,
      likes: envelope.likes,
      passes: envelope.passes,
      matches: envelope.matches,
      likedBy: envelope.likedBy,
      membership: envelope.membership,
      chatDay: envelope.chatDay,
      chatSentToday: envelope.chatSentToday,
      conversations: await hydrateConversations(
        masterKey,
        envelope.conversations,
        envelope.matches,
      ),
    }
  }

  return {
    profile: null,
    onboardingComplete: envelope.onboardingComplete,
    likes: envelope.likes,
    passes: envelope.passes,
    matches: envelope.matches,
    likedBy: envelope.likedBy,
    membership: envelope.membership,
    chatDay: envelope.chatDay,
    chatSentToday: envelope.chatSentToday,
    conversations: await hydrateConversations(
      masterKey,
      envelope.conversations,
      envelope.matches,
    ),
  }
}

async function hydrateV3(
  masterKey: CryptoKey,
  envelope: PersistedStateV3,
): Promise<AppState> {
  let profile: UserProfile | null = null
  if (envelope.profile) {
    profile = await decryptProfile(masterKey, envelope.profile)
    if (!profile) {
      throw new HydrateError('Saved profile data could not be decrypted.')
    }
  }

  const activity = envelope.activity
    ? await decryptActivity(
        masterKey,
        envelope.activity,
        envelope.onboardingComplete,
      )
    : {
        likes: [],
        passes: [],
        matches: [],
        likedBy: defaultState().likedBy,
        onboardingComplete: envelope.onboardingComplete,
        membership: defaultState().membership,
        chatDay: defaultState().chatDay,
        chatSentToday: defaultState().chatSentToday,
      }

  return {
    profile,
    onboardingComplete: activity.onboardingComplete,
    likes: activity.likes,
    passes: activity.passes,
    matches: activity.matches,
    likedBy: activity.likedBy,
    membership: activity.membership,
    chatDay: activity.chatDay,
    chatSentToday: activity.chatSentToday,
    conversations: await hydrateConversations(
      masterKey,
      envelope.conversations,
      activity.matches,
    ),
  }
}

async function quarantineStorageKey(key: string): Promise<void> {
  try {
    await sealStorageRecord(key)
  } catch {
    localStorage.removeItem(key)
  }
}

function readRawRecord(
  key: string,
  quarantined: Record<string, string> | null,
): string | null {
  const live = localStorage.getItem(key)
  if (live !== null) return live
  if (quarantined && typeof quarantined[key] === 'string') return quarantined[key]!
  const legacyCopy = `${key}_quarantine`
  const liveCopy = localStorage.getItem(legacyCopy)
  if (liveCopy !== null) return liveCopy
  if (quarantined && typeof quarantined[legacyCopy] === 'string') {
    return quarantined[legacyCopy]!
  }
  return null
}

function readPresentJson(
  key: string,
  quarantined: Record<string, string> | null,
): { present: boolean; value: unknown; raw: string | null } {
  const raw = readRawRecord(key, quarantined)
  if (raw === null) return { present: false, value: null, raw: null }
  try {
    return { present: true, value: JSON.parse(raw) as unknown, raw }
  } catch {
    throw new HydrateError('Saved app data is unreadable.')
  }
}

function removeLegacyPlaintextKeys(): void {
  localStorage.removeItem(STORAGE_KEY_V2)
  localStorage.removeItem(STORAGE_KEY_V1)
  localStorage.removeItem(`${STORAGE_KEY_V2}_quarantine`)
  localStorage.removeItem(`${STORAGE_KEY_V1}_quarantine`)
  localStorage.removeItem(`${STORAGE_KEY}_quarantine`)
}

/**
 * Decrypt persisted state into memory. Invalid or tampered records fail closed.
 * Migrates v1/v2 into encrypted v3 only after the caller has unlocked the master key.
 * Legacy plaintext is never returned to the UI without a successful decrypt/migrate.
 */
export async function hydrateState(masterKey: CryptoKey): Promise<AppState> {
  let quarantined: Record<string, string> | null = null
  try {
    quarantined = await readQuarantinedRecords()
  } catch (err) {
    if (err instanceof QuarantineError) {
      throw new HydrateError(err.message)
    }
    throw new HydrateError('Quarantined data could not be recovered.')
  }

  const finish = async (loaded: AppState): Promise<AppState> => {
    removeLegacyPlaintextKeys()
    await clearPlaintextQuarantine()
    return loaded
  }

  try {
    const v3 = readPresentJson(STORAGE_KEY, quarantined)
    if (v3.present) {
      const envelope = parseV3Envelope(v3.value)
      if (!envelope) {
        if (localStorage.getItem(STORAGE_KEY) !== null) {
          await quarantineStorageKey(STORAGE_KEY)
        }
        throw new HydrateError('Saved app data is unreadable.')
      }
      const loaded = await hydrateV3(masterKey, envelope)
      return finish(loaded)
    }

    const v2 = readPresentJson(STORAGE_KEY_V2, quarantined)
    if (v2.present) {
      const envelope = parseV2Envelope(v2.value)
      if (!envelope) {
        if (localStorage.getItem(STORAGE_KEY_V2) !== null) {
          await quarantineStorageKey(STORAGE_KEY_V2)
        }
        throw new HydrateError('Saved app data is unreadable.')
      }
      const migrated = await hydrateV2(masterKey, envelope)
      await persistState(migrated, masterKey)
      localStorage.removeItem(STORAGE_KEY_V2)
      localStorage.removeItem(STORAGE_KEY_V1)
      return finish(migrated)
    }

    const v1 = readPresentJson(STORAGE_KEY_V1, quarantined)
    if (v1.present) {
      if (!isRecord(v1.value)) {
        if (localStorage.getItem(STORAGE_KEY_V1) !== null) {
          await quarantineStorageKey(STORAGE_KEY_V1)
        }
        throw new HydrateError('Saved app data is unreadable.')
      }
      const migrated = await migrateV1State(masterKey, v1.value)
      await persistState(migrated, masterKey)
      localStorage.removeItem(STORAGE_KEY_V1)
      return finish(migrated)
    }
  } catch (err) {
    if (err instanceof HydrateError) throw err
    throw new HydrateError('Saved app data could not be migrated.')
  }

  if (hasQuarantinedVaultData()) {
    await clearPlaintextQuarantine()
  }
  return defaultState()
}

export async function persistState(
  state: AppState,
  masterKey: CryptoKey,
  unwrapMaster: CryptoKey = masterKey,
): Promise<void> {
  try {
    const parsedProfile = state.profile ? parseUserProfile(state.profile) : null
    if (state.profile && !parsedProfile) {
      throw new PersistError('Profile data is invalid and was not saved.')
    }
    const profile = parsedProfile
      ? await encryptProfile(masterKey, parsedProfile)
      : null

    const conversations: PersistedConversationV2[] = []
    const matchSet = new Set(state.matches)
    for (const conversation of state.conversations) {
      if (!matchSet.has(conversation.matchId)) continue
      conversations.push(
        await encryptConversation(masterKey, conversation, unwrapMaster),
      )
    }

    const activity = sanitizeActivity({
      onboardingComplete: state.onboardingComplete,
      likes: state.likes,
      passes: state.passes,
      matches: state.matches,
      likedBy: state.likedBy,
      membership: state.membership,
      chatDay: state.chatDay,
      chatSentToday: state.chatSentToday,
    })

    const envelope: PersistedStateV3 = {
      v: 3,
      profile,
      onboardingComplete: false,
      activity: await encryptActivity(masterKey, activity),
      conversations,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope))
    removeLegacyPlaintextKeys()
  } catch (err) {
    if (err instanceof PersistError) throw err
    const quota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    throw new PersistError(
      quota
        ? 'This browser is out of storage space, so changes could not be saved.'
        : 'Could not encrypt or save data on this device.',
    )
  }
}

export async function persistRewrappedState(
  state: AppState,
  oldMaster: CryptoKey,
  newMaster: CryptoKey,
): Promise<void> {
  await persistState(state, newMaster, oldMaster)
}

export async function clearState(): Promise<void> {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(STORAGE_KEY_V2)
  localStorage.removeItem(STORAGE_KEY_V1)
  localStorage.removeItem(`${STORAGE_KEY}_quarantine`)
  localStorage.removeItem(`${STORAGE_KEY_V2}_quarantine`)
  localStorage.removeItem(`${STORAGE_KEY_V1}_quarantine`)
  await clearPlaintextQuarantine()
  clearLocalAccount()
  await clearMasterKey()
}
