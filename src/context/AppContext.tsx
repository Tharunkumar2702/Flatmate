import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { MOCK_PROFILES } from '../data/mockProfiles'
import { oppositeRole } from '../types'
import { isNearby } from '../utils/geo'
import {
  FREE_DAILY_MESSAGE_LIMIT,
  type AppState,
  type ConversationView,
  type DecryptedMessage,
  type EncryptedStoredMessage,
  type StoredConversation,
  type UserProfile,
} from '../types'
import {
  AuthRecordCorruptError,
  hasLegacyAuthRecord,
  passphraseIssue,
  readAuthRecord,
  verifyLegacyPassphrase,
} from '../utils/auth'
import { getMockReplies } from '../utils/chatReplies'
import {
  createMessageId,
  decryptText,
  encryptText,
  generateConversationKey,
  MasterKeyCorruptError,
  MasterKeyMissingError,
  MasterKeyStorageError,
  messageAad,
  PassphraseUnwrapError,
  unwrapConversationKey,
  wrapConversationKey,
} from '../utils/crypto'
import {
  captureAndRemoveLegacyJwk,
  captureAndRemoveLegacyLiveMaster,
  hasPersistedVaultData,
  legacyJwkCorruptOnCapture,
  pendingLegacyJwkPresent,
  pendingLegacyLiveKeyPresent,
  persistPendingWrap,
  readStoredMaster,
  unlockMasterWithPassphrase,
} from '../utils/keyStore'
import {
  hasQuarantinedVaultData,
  lockedStorageHasReadableLeftovers,
  pendingQuarantineRecordsPresent,
  quarantineLeftoversAtBoot,
  QuarantineError,
  wipePendingQuarantineRecords,
} from '../utils/quarantine'
import {
  clearState,
  defaultState,
  hydrateState,
  HydrateError,
  persistRewrappedState,
  persistState,
  PersistError,
} from '../utils/storage'
import {
  isChatMessageId,
  isLiveRelayId,
  parseChatMessage,
  parseUserProfile,
  todayKey,
} from '../utils/validate'

const ME_SENDER = 'me'
const LOCKED_STATE: AppState = defaultState()
const RELAY_ORIGIN = 'http://127.0.0.1:8787'
const RELAY_USER_KEY = 'flatmatch_relay_user_v1'
const RELAY_PROFILES_KEY = 'flatmatch_relay_profiles_v1'
/** Survives locked-boot quarantine, which treats unknown flatmatch_* keys as leftovers. */
const RELAY_USER_KEY_STABLE = 'flatmatchRelayUserV1'
const RELAY_PROFILES_KEY_STABLE = 'flatmatchRelayProfilesV1'

function readRelayUserId(): string | null {
  try {
    const stable = localStorage.getItem(RELAY_USER_KEY_STABLE)
    if (isLiveRelayId(stable)) return stable
    const named = localStorage.getItem(RELAY_USER_KEY)
    if (isLiveRelayId(named)) return named
  } catch {
    return null
  }
  return null
}

function writeRelayUserId(id: string): void {
  try {
    localStorage.setItem(RELAY_USER_KEY, id)
  } catch {
    // Named key is best-effort; quarantine may drop it while locked.
  }
  try {
    localStorage.setItem(RELAY_USER_KEY_STABLE, id)
  } catch {
    // This tab can still register for the current session.
  }
}

function getOrCreateRelayUserId(): string {
  const existing = readRelayUserId()
  const id = existing ?? `u_${crypto.randomUUID().replace(/-/g, '')}`
  writeRelayUserId(id)
  return id
}

function readCachedLiveProfiles(): Record<string, UserProfile> {
  try {
    const raw =
      localStorage.getItem(RELAY_PROFILES_KEY_STABLE) ??
      localStorage.getItem(RELAY_PROFILES_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: Record<string, UserProfile> = {}
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isLiveRelayId(id)) continue
      const profile = parseUserProfile(value)
      if (profile) result[id] = { ...profile, id }
    }
    return result
  } catch {
    return {}
  }
}

function writeCachedLiveProfiles(profiles: Record<string, UserProfile>): void {
  const raw = JSON.stringify(profiles)
  try {
    localStorage.setItem(RELAY_PROFILES_KEY, raw)
  } catch {
    // Named cache is best-effort.
  }
  try {
    localStorage.setItem(RELAY_PROFILES_KEY_STABLE, raw)
  } catch {
    // Cache is best-effort so matches still work in-memory.
  }
}

function parseLiveProfile(value: unknown, fallbackId?: string): UserProfile | null {
  const parsed = parseUserProfile(value)
  if (!parsed) return null
  const id = isLiveRelayId(parsed.id)
    ? parsed.id
    : isLiveRelayId(fallbackId)
      ? fallbackId
      : null
  if (!id) return null
  return { ...parsed, id }
}

async function relayJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${RELAY_ORIGIN}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  if (!response.ok) {
    throw new Error('Relay request failed.')
  }
  return (await response.json()) as T
}

interface AppContextValue {
  state: AppState
  profile: UserProfile | null
  saveProfile: (profile: UserProfile, completeOnboarding?: boolean) => void
  likeProfile: (id: string) => Promise<{ matched: boolean }>
  passProfile: (id: string) => void
  likeBack: (id: string) => Promise<{ matched: boolean }>
  resetApp: () => Promise<void>
  lockSession: () => void
  signup: (passphrase: string) => Promise<void>
  login: (passphrase: string) => Promise<void>
  discoverQueue: UserProfile[]
  matchProfiles: UserProfile[]
  incomingLikes: UserProfile[]
  relayProfile: UserProfile | null
  incomingLikeNotice: UserProfile | null
  dismissIncomingLikeNotice: () => void
  getMatchProfile: (id: string) => UserProfile | null
  /** Decrypted conversation previews, newest activity first. */
  conversations: ConversationView[]
  getConversation: (matchId: string) => ConversationView | null
  openOrCreateChat: (matchId: string) => Promise<void>
  pullRelayThread: (matchId: string) => Promise<void>
  sendMessage: (matchId: string, body: string) => Promise<void>
  markChatRead: (matchId: string) => void
  totalUnread: number
  chatReady: boolean
  storageReady: boolean
  sessionUnlocked: boolean
  hasAccount: boolean
  hasExistingVault: boolean
  keyError: string | null
  persistError: string | null
  clearPersistError: () => void
  isPremium: boolean
  /** Remaining free-tier outgoing messages today; null when premium. */
  messagesRemaining: number | null
  upgradeToPremium: () => void
  canStartCall: boolean
}

function freeSendsUsedToday(state: AppState, day = todayKey()): number {
  if (state.chatDay !== day) return 0
  return state.chatSentToday
}

function remainingFreeMessages(state: AppState): number {
  return Math.max(0, FREE_DAILY_MESSAGE_LIMIT - freeSendsUsedToday(state))
}

function freeLimitError(): Error {
  return new Error(
    `Free accounts can send ${FREE_DAILY_MESSAGE_LIMIT} messages per day. Unlock Premium (demo) for unlimited chat.`,
  )
}

const AppContext = createContext<AppContextValue | null>(null)

function hasCurrentMatch(state: AppState, matchId: string): boolean {
  return state.matches.includes(matchId)
}

function errorMessage(err: unknown, fallback: string): string {
  if (
    err instanceof MasterKeyCorruptError ||
    err instanceof MasterKeyMissingError ||
    err instanceof MasterKeyStorageError ||
    err instanceof HydrateError ||
    err instanceof PersistError ||
    err instanceof AuthRecordCorruptError ||
    err instanceof PassphraseUnwrapError ||
    err instanceof QuarantineError
  ) {
    return err.message
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

async function decryptConversation(
  masterKey: CryptoKey,
  stored: StoredConversation,
): Promise<ConversationView> {
  const convoKey = await unwrapConversationKey(masterKey, stored.wrappedKey)
  const messages: DecryptedMessage[] = []

  for (const msg of stored.messages) {
    try {
      const body = await decryptText(
        convoKey,
        {
          ciphertext: msg.ciphertext,
          iv: msg.iv,
        },
        messageAad(stored.matchId, msg.id, msg.senderId),
      )
      messages.push({
        id: msg.id,
        senderId: msg.senderId,
        createdAt: msg.createdAt,
        body,
      })
    } catch {
      messages.push({
        id: msg.id,
        senderId: msg.senderId,
        createdAt: msg.createdAt,
        body: '[Unable to decrypt]',
      })
    }
  }

  const last = messages[messages.length - 1] ?? null
  const unreadCount = messages.filter(
    (m) => m.senderId !== ME_SENDER && m.createdAt > stored.lastReadAt,
  ).length

  return {
    matchId: stored.matchId,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
    messages,
    unreadCount,
    lastMessagePreview: last?.body ?? null,
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => defaultState())
  const [conversations, setConversations] = useState<ConversationView[]>([])
  const [chatReady, setChatReady] = useState(false)
  const [storageReady, setStorageReady] = useState(false)
  const [sessionUnlocked, setSessionUnlocked] = useState(false)
  const [hasAccount, setHasAccount] = useState(false)
  const [hasExistingVault, setHasExistingVault] = useState(false)
  const [keyError, setKeyError] = useState<string | null>(null)
  const [persistError, setPersistError] = useState<string | null>(null)
  const masterKeyRef = useRef<CryptoKey | null>(null)
  const sessionUnlockedRef = useRef(false)
  const stateRef = useRef(state)
  const hydratedRef = useRef(false)
  const persistChain = useRef(Promise.resolve())
  const replyTimers = useRef<Map<string, number>>(new Map())
  const sessionEpochRef = useRef(0)
  const [relayUserId] = useState(() => getOrCreateRelayUserId())

  useEffect(() => {
    writeRelayUserId(relayUserId)
  }, [relayUserId, storageReady])
  const [liveProfiles, setLiveProfiles] = useState<Record<string, UserProfile>>(
    () => readCachedLiveProfiles(),
  )
  const [relayDeck, setRelayDeck] = useState<UserProfile[]>([])
  const [incomingLikes, setIncomingLikes] = useState<UserProfile[]>([])
  const [relayProfile, setRelayProfile] = useState<UserProfile | null>(null)
  const [incomingLikeNotice, setIncomingLikeNotice] = useState<UserProfile | null>(
    null,
  )
  const liveProfilesRef = useRef(liveProfiles)
  const eventsRef = useRef<EventSource | null>(null)
  liveProfilesRef.current = liveProfiles

  stateRef.current = state
  sessionUnlockedRef.current = sessionUnlocked

  const sessionIsLive = useCallback((epoch: number) => {
    return (
      sessionEpochRef.current === epoch &&
      sessionUnlockedRef.current &&
      hydratedRef.current &&
      masterKeyRef.current !== null
    )
  }, [])

  const requireUnlockedMaster = useCallback((): CryptoKey => {
    if (!sessionUnlockedRef.current || !hydratedRef.current) {
      throw new Error('Unlock with your passphrase to continue.')
    }
    const master = masterKeyRef.current
    if (!master) {
      throw new Error('Unlock with your passphrase to continue.')
    }
    return master
  }, [])

  const queuePersist = useCallback((next: AppState) => {
    const master = masterKeyRef.current
    const epoch = sessionEpochRef.current
    if (!master || !hydratedRef.current || !sessionUnlockedRef.current) return
    persistChain.current = persistChain.current
      .then(() => {
        if (sessionEpochRef.current !== epoch || !sessionUnlockedRef.current) {
          return
        }
        return persistState(next, master)
      })
      .then(() => {
        if (sessionEpochRef.current !== epoch) return
        setPersistError(null)
      })
      .catch((err: unknown) => {
        if (sessionEpochRef.current !== epoch) return
        setPersistError(
          errorMessage(err, 'Could not save encrypted data on this device.'),
        )
      })
  }, [])

  const commit = useCallback(
    (next: AppState) => {
      if (!sessionUnlockedRef.current || !hydratedRef.current) return
      stateRef.current = next
      setState(next)
      queuePersist(next)
    },
    [queuePersist],
  )

  const refreshConversations = useCallback(
    async (
      conversationsStored: StoredConversation[],
      matches: string[],
      epoch = sessionEpochRef.current,
    ) => {
      if (!sessionIsLive(epoch)) {
        if (sessionEpochRef.current === epoch) setConversations([])
        return
      }
      const master = masterKeyRef.current
      if (!master) {
        if (sessionEpochRef.current === epoch) setConversations([])
        return
      }
      const allowed = conversationsStored.filter((c) => matches.includes(c.matchId))
      const views = await Promise.all(
        allowed.map((c) => decryptConversation(master, c)),
      )
      if (!sessionIsLive(epoch)) {
        if (sessionEpochRef.current === epoch) setConversations([])
        return
      }
      views.sort((a, b) => b.updatedAt - a.updatedAt)
      setConversations(views)
    },
    [sessionIsLive],
  )

  const wipeMemory = useCallback(() => {
    sessionEpochRef.current += 1
    replyTimers.current.forEach((id) => window.clearTimeout(id))
    replyTimers.current.clear()
    eventsRef.current?.close()
    eventsRef.current = null
    masterKeyRef.current = null
    hydratedRef.current = false
    sessionUnlockedRef.current = false
    setSessionUnlocked(false)
    setChatReady(false)
    setConversations([])
    setRelayDeck([])
    setIncomingLikes([])
    setRelayProfile(null)
    setIncomingLikeNotice(null)
    const next = defaultState()
    stateRef.current = next
    setState(next)
  }, [])

  const finishUnlock = useCallback(
    async (masterKey: CryptoKey, loaded: AppState, persist: boolean) => {
      if (persist) {
        await persistState(loaded, masterKey)
      }
      const epoch = sessionEpochRef.current
      masterKeyRef.current = masterKey
      const views = await (async () => {
        const allowed = loaded.conversations.filter((c) =>
          loaded.matches.includes(c.matchId),
        )
        const decrypted = await Promise.all(
          allowed.map((c) => decryptConversation(masterKey, c)),
        )
        decrypted.sort((a, b) => b.updatedAt - a.updatedAt)
        return decrypted
      })()
      if (sessionEpochRef.current !== epoch) {
        masterKeyRef.current = null
        return
      }
      stateRef.current = loaded
      setState(loaded)
      hydratedRef.current = true
      setConversations(views)
      setChatReady(true)
      sessionUnlockedRef.current = true
      setSessionUnlocked(true)
      setHasExistingVault(true)
      setHasAccount(true)
    },
    [],
  )

  const unlockVault = useCallback(
    async (passphrase: string, mode: 'signup' | 'login') => {
      const issue = passphraseIssue(passphrase)
      if (issue) throw new Error(issue)

      if (
        mode === 'signup' &&
        (hasQuarantinedVaultData() || pendingQuarantineRecordsPresent())
      ) {
        throw new Error(
          'This device already has encrypted FlatMatch data. Unlock with the original passphrase, or reset app data.',
        )
      }

      let legacyPassphraseOk = false
      if (mode === 'login') {
        const stored = await readStoredMaster()
        if (stored.kind !== 'wrapped') {
          if (hasLegacyAuthRecord()) {
            readAuthRecord()
            legacyPassphraseOk = await verifyLegacyPassphrase(passphrase)
            if (!legacyPassphraseOk) {
              throw new Error('Incorrect passphrase.')
            }
          } else {
            throw new Error(
              'The passphrase record is missing, so this vault cannot be opened with a new passphrase. Reset app data to continue.',
            )
          }
        }
      }

      const unlocked = await unlockMasterWithPassphrase({
        passphrase,
        mode,
        legacyPassphraseOk,
      })

      if (unlocked.rekeyFromLegacyLive && unlocked.legacyLiveKey) {
        const loaded = await hydrateState(unlocked.legacyLiveKey)
        if (unlocked.createdNewVault) {
          throw new MasterKeyMissingError()
        }
        await persistRewrappedState(
          loaded,
          unlocked.legacyLiveKey,
          unlocked.masterKey,
        )
        await persistPendingWrap(unlocked.pendingWrap)
        const reloaded = await hydrateState(unlocked.masterKey)
        try {
          localStorage.removeItem('flatmatch_auth_v1')
        } catch {
          // Legacy hash is unused after wrap.
        }
        await finishUnlock(unlocked.masterKey, reloaded, false)
        return
      }

      if (unlocked.pendingWrap) {
        await persistPendingWrap(unlocked.pendingWrap)
      }

      const loaded = unlocked.createdNewVault
        ? defaultState()
        : await hydrateState(unlocked.masterKey)

      if (unlocked.createdNewVault && hasPersistedVaultData()) {
        throw new MasterKeyMissingError()
      }

      try {
        localStorage.removeItem('flatmatch_auth_v1')
      } catch {
        // Wrapped unlock does not use the legacy hash.
      }

      await finishUnlock(
        unlocked.masterKey,
        loaded,
        unlocked.createdNewVault || hasPersistedVaultData(),
      )
    },
    [finishUnlock],
  )

  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      try {
        captureAndRemoveLegacyJwk()
        await captureAndRemoveLegacyLiveMaster()
        const quarantine = await quarantineLeftoversAtBoot()
        if (hasLegacyAuthRecord()) {
          readAuthRecord()
        }
        const stored = await readStoredMaster()
        if (cancelled) return

        const vaultPresent =
          hasPersistedVaultData() ||
          pendingLegacyJwkPresent() ||
          pendingLegacyLiveKeyPresent() ||
          pendingQuarantineRecordsPresent() ||
          hasQuarantinedVaultData() ||
          stored.kind !== 'none'
        const wrapped = stored.kind === 'wrapped'
        const recoverableLegacy =
          hasLegacyAuthRecord() &&
          (pendingLegacyJwkPresent() ||
            pendingLegacyLiveKeyPresent() ||
            stored.kind === 'legacy-live')

        setHasAccount(wrapped || hasLegacyAuthRecord())
        setHasExistingVault(vaultPresent)
        setKeyError(null)

        if (quarantine.failedClosed || lockedStorageHasReadableLeftovers()) {
          setKeyError(
            'Leftover readable data could not be recovered after the sealing key was removed from disk. Reset app data to continue.',
          )
        } else if (stored.kind === 'legacy-live') {
          setKeyError(
            'A live encryption key was still stored on this device and could not be locked away. Reset app data to continue.',
          )
        } else if (legacyJwkCorruptOnCapture() && stored.kind === 'none' && vaultPresent && !wrapped) {
          setKeyError(
            'The stored encryption key is unreadable. Reset app data to create a new key.',
          )
        } else if (vaultPresent && !wrapped && !recoverableLegacy) {
          setKeyError(
            'Encrypted data is present but the original encryption key or passphrase record is missing. Reset app data to continue. Existing chats cannot be recovered, and a new passphrase cannot open this vault.',
          )
        }
      } catch (err) {
        if (cancelled) return
        setKeyError(
          errorMessage(
            err,
            'Could not read the local passphrase or encryption key. Reset app data to continue.',
          ),
        )
      } finally {
        if (!cancelled) setStorageReady(true)
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydratedRef.current || !chatReady || !sessionUnlocked) return
    void refreshConversations(
      state.conversations,
      state.matches,
      sessionEpochRef.current,
    )
  }, [state.conversations, state.matches, chatReady, sessionUnlocked, refreshConversations])

  useEffect(() => {
    return () => {
      replyTimers.current.forEach((id) => window.clearTimeout(id))
      replyTimers.current.clear()
      masterKeyRef.current = null
    }
  }, [])

  const signup = useCallback(
    async (passphrase: string) => {
      try {
        await unlockVault(passphrase, 'signup')
        setKeyError(null)
      } catch (err) {
        wipeMemory()
        const message = errorMessage(
          err,
          'Could not create a local encrypted vault. Reset app data to continue.',
        )
        setKeyError(message)
        throw err
      }
    },
    [unlockVault, wipeMemory],
  )

  const login = useCallback(
    async (passphrase: string) => {
      try {
        await unlockVault(passphrase, 'login')
        setKeyError(null)
      } catch (err) {
        wipeMemory()
        if (
          err instanceof PassphraseUnwrapError ||
          (err instanceof Error && err.message === 'Incorrect passphrase.')
        ) {
          throw new Error('Incorrect passphrase.')
        }
        const message = errorMessage(
          err,
          'Could not unlock local encrypted data. Reset app data to continue.',
        )
        setKeyError(message)
        throw err
      }
    },
    [unlockVault, wipeMemory],
  )

  const lockSession = useCallback(() => {
    wipeMemory()
    wipePendingQuarantineRecords()
    setPersistError(null)
  }, [wipeMemory])

  const saveProfile = useCallback(
    (profile: UserProfile, completeOnboarding = true) => {
      if (!sessionUnlockedRef.current) return
      const parsed = parseUserProfile(profile)
      if (!parsed) return
      const prev = stateRef.current
      commit({
        ...prev,
        profile: parsed,
        onboardingComplete: completeOnboarding
          ? true
          : prev.onboardingComplete,
      })
    },
    [commit],
  )

  const likeProfile = useCallback(
    async (id: string) => {
      if (!sessionUnlockedRef.current) return { matched: false }
      const prev = stateRef.current
      const viewer = prev.profile
      const target =
        MOCK_PROFILES.find((profile) => profile.id === id) ??
        relayDeck.find((profile) => profile.id === id) ??
        liveProfiles[id] ??
        null
      if (
        !viewer?.lookingFor ||
        !target?.lookingFor ||
        target.lookingFor !== oppositeRole(viewer.lookingFor) ||
        !isNearby(viewer.city, target.city)
      ) {
        return { matched: false }
      }

      if (isLiveRelayId(id)) {
        if (id === relayUserId) return { matched: false }
        try {
          const result = await relayJson<{ matched?: unknown }>('/like', {
            method: 'POST',
            body: JSON.stringify({ from: relayUserId, to: id }),
          })
          const latest = stateRef.current
          const likes = latest.likes.includes(id)
            ? latest.likes
            : [...latest.likes, id]
          const passes = latest.passes.filter((item) => item !== id)
          const matched = result.matched === true
          if (matched) {
            const likedBy = latest.likedBy.includes(id)
              ? latest.likedBy
              : [...latest.likedBy, id]
            const matches = latest.matches.includes(id)
              ? latest.matches
              : [...latest.matches, id]
            commit({ ...latest, likes, passes, likedBy, matches })
          } else {
            commit({ ...latest, likes, passes })
          }
          setRelayDeck((current) => current.filter((item) => item.id !== id))
          setIncomingLikes((current) => current.filter((item) => item.id !== id))
          setIncomingLikeNotice((current) => (current?.id === id ? null : current))
          return { matched }
        } catch {
          return { matched: false }
        }
      }

      if (!MOCK_PROFILES.some((p) => p.id === id)) {
        return { matched: false }
      }
      const alreadyHandled =
        prev.likes.includes(id) || prev.passes.includes(id)
      const matched = alreadyHandled
        ? prev.matches.includes(id)
        : prev.likedBy.includes(id)

      if (!alreadyHandled) {
        if (prev.likes.includes(id) || prev.passes.includes(id)) {
          return { matched }
        }
        const likes = [...prev.likes, id]
        const isMutual = prev.likedBy.includes(id)
        const matches =
          isMutual && !prev.matches.includes(id)
            ? [...prev.matches, id]
            : prev.matches
        commit({ ...prev, likes, matches })
      }

      return { matched }
    },
    [commit, liveProfiles, relayDeck, relayUserId],
  )

  const passProfile = useCallback(
    (id: string) => {
      if (!sessionUnlockedRef.current) return
      const prev = stateRef.current
      if (isLiveRelayId(id)) {
        if (prev.passes.includes(id) && !prev.likes.includes(id)) {
          setIncomingLikes((current) => current.filter((item) => item.id !== id))
          setRelayDeck((current) => current.filter((item) => item.id !== id))
          return
        }
        commit({
          ...prev,
          passes: prev.passes.includes(id) ? prev.passes : [...prev.passes, id],
          likes: prev.likes.filter((item) => item !== id),
        })
        setIncomingLikes((current) => current.filter((item) => item.id !== id))
        setRelayDeck((current) => current.filter((item) => item.id !== id))
        setIncomingLikeNotice((current) => (current?.id === id ? null : current))
        void relayJson('/pass', {
          method: 'POST',
          body: JSON.stringify({ from: relayUserId, to: id }),
        }).catch(() => {
          // Local pass still hides the profile if the relay is briefly down.
        })
        return
      }
      if (!MOCK_PROFILES.some((p) => p.id === id)) return
      if (prev.likes.includes(id) || prev.passes.includes(id)) return
      commit({ ...prev, passes: [...prev.passes, id] })
    },
    [commit, relayUserId],
  )

  const likeBack = useCallback(
    (id: string) => likeProfile(id),
    [likeProfile],
  )

  const dismissIncomingLikeNotice = useCallback(() => {
    setIncomingLikeNotice(null)
  }, [])

  const resetApp = useCallback(async () => {
    wipeMemory()
    wipePendingQuarantineRecords()
    await clearState()
    setHasAccount(false)
    setHasExistingVault(false)
    setKeyError(null)
    setPersistError(null)
    setStorageReady(true)
  }, [wipeMemory])

  const appendEncryptedMessage = useCallback(
    (
      matchId: string,
      encrypted: EncryptedStoredMessage,
      extras?: Partial<StoredConversation>,
    ) => {
      if (!sessionUnlockedRef.current) return
      const prev = stateRef.current
      if (!hasCurrentMatch(prev, matchId)) return
      const current = prev.conversations.find((c) => c.matchId === matchId)
      if (!current) return
      if (current.messages.some((msg) => msg.id === encrypted.id)) return

      const known: EncryptedStoredMessage = {
        id: encrypted.id,
        senderId: encrypted.senderId,
        createdAt: encrypted.createdAt,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
      }

      commit({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.matchId === matchId
            ? {
                ...c,
                ...extras,
                messages: [...c.messages, known],
                updatedAt: Math.max(c.updatedAt, known.createdAt),
              }
            : c,
        ),
      })
    },
    [commit],
  )

  const ensureConversation = useCallback(
    async (matchId: string, markRead: boolean) => {
      const master = requireUnlockedMaster()
      const epoch = sessionEpochRef.current
      if (!hasCurrentMatch(stateRef.current, matchId)) return

      const prev = stateRef.current
      if (!hasCurrentMatch(prev, matchId)) return
      const existing = prev.conversations.find((c) => c.matchId === matchId)
      if (existing) {
        if (!markRead) return
        commit({
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.matchId === matchId ? { ...c, lastReadAt: Date.now() } : c,
          ),
        })
        return
      }

      const convoKey = await generateConversationKey()
      if (!sessionIsLive(epoch)) {
        throw new Error('Unlock with your passphrase to continue.')
      }
      const wrappedKey = await wrapConversationKey(master, convoKey)
      const now = Date.now()
      const nextConvo: StoredConversation = {
        matchId,
        createdAt: now,
        updatedAt: now,
        wrappedKey,
        messages: [],
        mockReplyIndex: 0,
        lastReadAt: markRead ? now : 0,
      }

      const latest = stateRef.current
      if (!sessionIsLive(epoch)) {
        throw new Error('Unlock with your passphrase to continue.')
      }
      if (!hasCurrentMatch(latest, matchId)) return
      if (latest.conversations.some((c) => c.matchId === matchId)) return

      commit({
        ...latest,
        conversations: [...latest.conversations, nextConvo],
      })
    },
    [commit, requireUnlockedMaster, sessionIsLive],
  )

  const openOrCreateChat = useCallback(
    async (matchId: string) => {
      await ensureConversation(matchId, true)
    },
    [ensureConversation],
  )

  const ingestRelayMessage = useCallback(
    async (raw: unknown) => {
      if (!raw || typeof raw !== 'object') return
      const item = raw as {
        id?: unknown
        from?: unknown
        to?: unknown
        body?: unknown
        createdAt?: unknown
      }
      const id = isChatMessageId(item.id) ? item.id : ''
      const from = typeof item.from === 'string' ? item.from : ''
      const to = typeof item.to === 'string' ? item.to : ''
      const body = parseChatMessage(item.body)
      const createdAt =
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now()
      if (!id || !body || !isLiveRelayId(from) || !isLiveRelayId(to)) return
      if (from === to) return
      if (from !== relayUserId && to !== relayUserId) return

      const peerId = from === relayUserId ? to : from
      if (!isLiveRelayId(peerId) || !hasCurrentMatch(stateRef.current, peerId)) {
        return
      }

      await ensureConversation(peerId, false)
      if (!sessionUnlockedRef.current) return

      const existing = stateRef.current.conversations.find((c) => c.matchId === peerId)
      if (!existing || existing.messages.some((msg) => msg.id === id)) return

      let master: CryptoKey
      try {
        master = requireUnlockedMaster()
      } catch {
        return
      }
      const epoch = sessionEpochRef.current
      const senderId = from === relayUserId ? ME_SENDER : peerId
      const convoKey = await unwrapConversationKey(master, existing.wrappedKey)
      if (!sessionIsLive(epoch)) return
      const payload = await encryptText(
        convoKey,
        body,
        messageAad(peerId, id, senderId),
      )
      const latest = stateRef.current.conversations.find((c) => c.matchId === peerId)
      if (!latest || latest.messages.some((msg) => msg.id === id)) return
      if (!hasCurrentMatch(stateRef.current, peerId)) return

      appendEncryptedMessage(peerId, {
        id,
        senderId,
        createdAt,
        ciphertext: payload.ciphertext,
        iv: payload.iv,
      })
    },
    [
      appendEncryptedMessage,
      ensureConversation,
      relayUserId,
      requireUnlockedMaster,
      sessionIsLive,
    ],
  )

  const pullRelayThread = useCallback(
    async (matchId: string) => {
      if (!isLiveRelayId(matchId) || !sessionUnlockedRef.current) return
      if (!hasCurrentMatch(stateRef.current, matchId)) return
      try {
        const payload = await relayJson<{ messages?: unknown }>(
          `/messages?userId=${encodeURIComponent(relayUserId)}&withId=${encodeURIComponent(matchId)}`,
        )
        if (!Array.isArray(payload.messages)) return
        for (const item of payload.messages) {
          await ingestRelayMessage(item)
        }
      } catch {
        // Relay may be briefly unavailable; local history stays visible.
      }
    },
    [ingestRelayMessage, relayUserId],
  )

  const scheduleMockReply = useCallback(
    (matchId: string) => {
      const existingTimer = replyTimers.current.get(matchId)
      if (existingTimer) window.clearTimeout(existingTimer)

      const delay = 900 + Math.floor(Math.random() * 900)
      const epoch = sessionEpochRef.current
      const timerId = window.setTimeout(() => {
        replyTimers.current.delete(matchId)
        void (async () => {
          if (!sessionIsLive(epoch)) return
          if (!hasCurrentMatch(stateRef.current, matchId)) return

          let master: CryptoKey
          try {
            master = requireUnlockedMaster()
          } catch {
            return
          }

          const convo = stateRef.current.conversations.find(
            (c) => c.matchId === matchId,
          )
          if (!convo) return

          const matchProfile = MOCK_PROFILES.find((p) => p.id === matchId)
          if (!matchProfile) return

          const replies = getMockReplies(matchProfile)
          if (convo.mockReplyIndex >= replies.length) return

          const replyBody = replies[convo.mockReplyIndex]!
          const replyIndex = convo.mockReplyIndex

          try {
            const convoKey = await unwrapConversationKey(
              master,
              convo.wrappedKey,
            )
            if (!sessionIsLive(epoch)) return
            const messageId = createMessageId()
            const payload = await encryptText(
              convoKey,
              replyBody,
              messageAad(matchId, messageId, matchId),
            )
            const encrypted: EncryptedStoredMessage = {
              id: messageId,
              senderId: matchId,
              createdAt: Date.now(),
              ciphertext: payload.ciphertext,
              iv: payload.iv,
            }

            const latest = stateRef.current.conversations.find(
              (c) => c.matchId === matchId,
            )
            if (!latest || latest.mockReplyIndex !== replyIndex) return
            if (!hasCurrentMatch(stateRef.current, matchId)) return
            if (!sessionIsLive(epoch)) return

            appendEncryptedMessage(matchId, encrypted, {
              mockReplyIndex: replyIndex + 1,
            })
          } catch (err) {
            setPersistError(
              errorMessage(err, 'Could not save a chat reply on this device.'),
            )
          }
        })()
      }, delay)

      replyTimers.current.set(matchId, timerId)
    },
    [appendEncryptedMessage, requireUnlockedMaster, sessionIsLive],
  )

  const sendMessage = useCallback(
    async (matchId: string, body: string) => {
      const master = requireUnlockedMaster()
      const epoch = sessionEpochRef.current
      if (!hasCurrentMatch(stateRef.current, matchId)) {
        throw new Error('Chat requires a current match')
      }

      const trimmed = parseChatMessage(body)
      if (!trimmed) return

      const beforeOpen = stateRef.current
      if (
        beforeOpen.membership !== 'premium' &&
        freeSendsUsedToday(beforeOpen) >= FREE_DAILY_MESSAGE_LIMIT
      ) {
        throw freeLimitError()
      }

      await openOrCreateChat(matchId)

      if (!sessionIsLive(epoch)) {
        throw new Error('Unlock with your passphrase to continue.')
      }
      if (!hasCurrentMatch(stateRef.current, matchId)) {
        throw new Error('Chat requires a current match')
      }

      const afterOpen = stateRef.current
      if (
        afterOpen.membership !== 'premium' &&
        freeSendsUsedToday(afterOpen) >= FREE_DAILY_MESSAGE_LIMIT
      ) {
        throw freeLimitError()
      }

      const convo = afterOpen.conversations.find((c) => c.matchId === matchId)
      if (!convo) throw new Error('Conversation not found')

      const convoKey = await unwrapConversationKey(master, convo.wrappedKey)
      if (!sessionIsLive(epoch)) {
        throw new Error('Unlock with your passphrase to continue.')
      }
      const messageId = createMessageId()
      const payload = await encryptText(
        convoKey,
        trimmed,
        messageAad(matchId, messageId, ME_SENDER),
      )
      const encrypted: EncryptedStoredMessage = {
        id: messageId,
        senderId: ME_SENDER,
        createdAt: Date.now(),
        ciphertext: payload.ciphertext,
        iv: payload.iv,
      }

      if (!sessionIsLive(epoch)) {
        throw new Error('Unlock with your passphrase to continue.')
      }
      const latest = stateRef.current
      if (!hasCurrentMatch(latest, matchId)) {
        throw new Error('Chat requires a current match')
      }
      if (!latest.conversations.some((c) => c.matchId === matchId)) {
        throw new Error('Conversation not found')
      }

      const today = todayKey()
      const isPremiumNow = latest.membership === 'premium'
      const usedToday = freeSendsUsedToday(latest, today)
      if (!isPremiumNow && usedToday >= FREE_DAILY_MESSAGE_LIMIT) {
        throw freeLimitError()
      }

      const known: EncryptedStoredMessage = {
        id: encrypted.id,
        senderId: encrypted.senderId,
        createdAt: encrypted.createdAt,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
      }

      if (isLiveRelayId(matchId)) {
        try {
          await relayJson('/messages', {
            method: 'POST',
            body: JSON.stringify({
              from: relayUserId,
              to: matchId,
              id: known.id,
              body: trimmed,
            }),
          })
        } catch {
          throw new Error('Could not deliver the message to the other person.')
        }
        if (!sessionIsLive(epoch)) {
          throw new Error('Unlock with your passphrase to continue.')
        }
      }

      const delivered = stateRef.current
      if (!hasCurrentMatch(delivered, matchId)) {
        throw new Error('Chat requires a current match')
      }
      if (!delivered.conversations.some((c) => c.matchId === matchId)) {
        throw new Error('Conversation not found')
      }

      commit({
        ...delivered,
        chatDay: isPremiumNow ? delivered.chatDay : today,
        chatSentToday: isPremiumNow ? delivered.chatSentToday : usedToday + 1,
        conversations: delivered.conversations.map((c) =>
          c.matchId === matchId
            ? {
                ...c,
                lastReadAt: known.createdAt,
                messages: c.messages.some((msg) => msg.id === known.id)
                  ? c.messages
                  : [...c.messages, known],
                updatedAt: known.createdAt,
              }
            : c,
        ),
      })
      if (!isLiveRelayId(matchId)) scheduleMockReply(matchId)
    },
    [
      commit,
      openOrCreateChat,
      relayUserId,
      requireUnlockedMaster,
      scheduleMockReply,
      sessionIsLive,
    ],
  )

  const markChatRead = useCallback(
    (matchId: string) => {
      if (!sessionUnlockedRef.current) return
      const prev = stateRef.current
      if (!hasCurrentMatch(prev, matchId)) return
      const convo = prev.conversations.find((c) => c.matchId === matchId)
      if (!convo) return
      const now = Date.now()
      if (convo.lastReadAt >= now) return
      commit({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.matchId === matchId ? { ...c, lastReadAt: now } : c,
        ),
      })
    },
    [commit],
  )

  const rememberLiveProfiles = useCallback((profiles: UserProfile[]) => {
    if (profiles.length === 0) return
    setLiveProfiles((prev) => {
      const next = { ...prev }
      let changed = false
      for (const profile of profiles) {
        if (!isLiveRelayId(profile.id)) continue
        next[profile.id] = profile
        changed = true
      }
      if (!changed) return prev
      liveProfilesRef.current = next
      writeCachedLiveProfiles(next)
      return next
    })
  }, [])

  const applyLiveMatch = useCallback(
    (withId: string, profile: UserProfile | null) => {
      if (!isLiveRelayId(withId)) return
      if (profile) rememberLiveProfiles([profile])
      const prev = stateRef.current
      const likes = prev.likes.includes(withId) ? prev.likes : [...prev.likes, withId]
      const likedBy = prev.likedBy.includes(withId)
        ? prev.likedBy
        : [...prev.likedBy, withId]
      const matches = prev.matches.includes(withId)
        ? prev.matches
        : [...prev.matches, withId]
      const passes = prev.passes.filter((id) => id !== withId)
      commit({ ...prev, likes, likedBy, matches, passes })
      setIncomingLikes((current) => current.filter((item) => item.id !== withId))
      setRelayDeck((current) => current.filter((item) => item.id !== withId))
      setIncomingLikeNotice((current) =>
        current?.id === withId ? null : current,
      )
    },
    [commit, rememberLiveProfiles],
  )

  const refreshRelayLists = useCallback(async () => {
    const epoch = sessionEpochRef.current
    try {
      const deck = await relayJson<{ profiles?: unknown }>(
        `/deck?userId=${encodeURIComponent(relayUserId)}`,
      )
      const likesPayload = await relayJson<{ likes?: unknown }>(
        `/likes?userId=${encodeURIComponent(relayUserId)}`,
      )
      if (!sessionIsLive(epoch)) return
      const deckProfiles: UserProfile[] = []
      if (Array.isArray(deck.profiles)) {
        for (const item of deck.profiles) {
          const profile = parseLiveProfile(item)
          if (profile && profile.id !== relayUserId) deckProfiles.push(profile)
        }
      }
      const pending: UserProfile[] = []
      if (Array.isArray(likesPayload.likes)) {
        for (const item of likesPayload.likes) {
          if (!item || typeof item !== 'object') continue
          const from = (item as { from?: unknown }).from
          const profile = parseLiveProfile(
            (item as { profile?: unknown }).profile,
            typeof from === 'string' ? from : undefined,
          )
          if (profile && profile.id !== relayUserId) pending.push(profile)
        }
      }
      rememberLiveProfiles([...deckProfiles, ...pending])
      const seen = new Set([
        ...stateRef.current.likes,
        ...stateRef.current.passes,
      ])
      setRelayDeck(deckProfiles.filter((profile) => !seen.has(profile.id)))
      setIncomingLikes(pending)
      const prev = stateRef.current
      const likedBy = [...prev.likedBy]
      let likedByChanged = false
      for (const profile of pending) {
        if (!likedBy.includes(profile.id)) {
          likedBy.push(profile.id)
          likedByChanged = true
        }
      }
      if (likedByChanged) commit({ ...prev, likedBy })
    } catch {
      // Relay may be down; mock deck still works.
    }
  }, [commit, relayUserId, rememberLiveProfiles, sessionIsLive])

  const recoverLiveMatches = useCallback(async () => {
    const epoch = sessionEpochRef.current
    const liveLikes = stateRef.current.likes.filter((id) => isLiveRelayId(id))
    for (const to of liveLikes) {
      if (!sessionIsLive(epoch)) return
      if (stateRef.current.matches.includes(to)) continue
      try {
        const result = await relayJson<{ matched?: unknown }>('/like', {
          method: 'POST',
          body: JSON.stringify({ from: relayUserId, to }),
        })
        if (!sessionIsLive(epoch)) return
        if (result.matched === true) {
          applyLiveMatch(to, liveProfilesRef.current[to] ?? null)
          void pullRelayThread(to)
        }
      } catch {
        // Unknown or unregistered peers stay unmatched until the relay is back.
      }
    }
  }, [applyLiveMatch, pullRelayThread, relayUserId, sessionIsLive])

  useEffect(() => {
    if (
      !sessionUnlocked ||
      !chatReady ||
      !state.onboardingComplete ||
      !state.profile?.lookingFor
    ) {
      eventsRef.current?.close()
      eventsRef.current = null
      return
    }

    const epoch = sessionEpochRef.current
    let cancelled = false
    let connecting = false
    const publicProfile = parseUserProfile({
      ...state.profile,
      id: relayUserId,
    })
    if (!publicProfile) return

    const connect = async () => {
      if (connecting) return
      connecting = true
      try {
        await relayJson('/register', {
          method: 'POST',
          body: JSON.stringify({
            userId: relayUserId,
            profile: { ...publicProfile, id: relayUserId },
          }),
        })
        if (cancelled || !sessionIsLive(epoch)) return
        setRelayProfile({ ...publicProfile, id: relayUserId })
        await refreshRelayLists()
        await recoverLiveMatches()
        if (cancelled || !sessionIsLive(epoch)) return
        for (const matchId of stateRef.current.matches) {
          if (!isLiveRelayId(matchId)) continue
          await pullRelayThread(matchId)
        }
        if (cancelled || !sessionIsLive(epoch)) return
        if (eventsRef.current && eventsRef.current.readyState !== EventSource.CLOSED) {
          return
        }
        const source = new EventSource(
          `${RELAY_ORIGIN}/events?userId=${encodeURIComponent(relayUserId)}`,
        )
        eventsRef.current = source
        source.addEventListener('incoming_like', (event) => {
          if (!sessionIsLive(epoch)) return
          try {
            const data = JSON.parse((event as MessageEvent).data) as {
              from?: unknown
              profile?: unknown
            }
            const profile = parseLiveProfile(
              data.profile,
              typeof data.from === 'string' ? data.from : undefined,
            )
            if (!profile) return
            rememberLiveProfiles([profile])
            setIncomingLikes((current) =>
              current.some((item) => item.id === profile.id)
                ? current
                : [...current, profile],
            )
            setIncomingLikeNotice(profile)
            const prev = stateRef.current
            if (!prev.likedBy.includes(profile.id)) {
              commit({ ...prev, likedBy: [...prev.likedBy, profile.id] })
            }
          } catch {
            // Ignore malformed relay events.
          }
        })
        source.addEventListener('chat_message', (event) => {
          if (!sessionIsLive(epoch)) return
          try {
            const data = JSON.parse((event as MessageEvent).data) as unknown
            void ingestRelayMessage(data)
          } catch {
            // Ignore malformed relay events.
          }
        })
        source.addEventListener('match', (event) => {
          if (!sessionIsLive(epoch)) return
          try {
            const data = JSON.parse((event as MessageEvent).data) as {
              withId?: unknown
              profile?: unknown
            }
            const withId = typeof data.withId === 'string' ? data.withId : ''
            const profile = parseLiveProfile(data.profile, withId)
            if (!isLiveRelayId(withId)) return
            applyLiveMatch(withId, profile)
            void pullRelayThread(withId)
          } catch {
            // Ignore malformed relay events.
          }
        })
      } catch {
        // Discover still shows mock profiles if the relay is unreachable.
      } finally {
        connecting = false
      }
    }

    void connect()
    const poll = window.setInterval(() => {
      if (!sessionIsLive(epoch)) return
      void connect()
    }, 4000)

    return () => {
      cancelled = true
      window.clearInterval(poll)
      eventsRef.current?.close()
      eventsRef.current = null
    }
  }, [
    applyLiveMatch,
    chatReady,
    commit,
    ingestRelayMessage,
    pullRelayThread,
    recoverLiveMatches,
    refreshRelayLists,
    relayUserId,
    rememberLiveProfiles,
    sessionIsLive,
    sessionUnlocked,
    state.onboardingComplete,
    state.profile,
  ])

  const upgradeToPremium = useCallback(() => {
    if (!sessionUnlockedRef.current || !hydratedRef.current) return
    const prev = stateRef.current
    if (prev.membership === 'premium') return
    commit({ ...prev, membership: 'premium' })
  }, [commit])

  const getConversation = useCallback(
    (matchId: string) => {
      if (!sessionUnlockedRef.current) return null
      if (!hasCurrentMatch(stateRef.current, matchId)) return null
      return conversations.find((c) => c.matchId === matchId) ?? null
    },
    [conversations],
  )

  const discoverQueue = useMemo(() => {
    if (!sessionUnlocked || !state.profile?.lookingFor) return []
    const viewer = state.profile
    const viewerRole = viewer.lookingFor
    if (!viewerRole) return []
    const wanted = oppositeRole(viewerRole)
    const seen = new Set([...state.likes, ...state.passes])
    const eligible = (profile: UserProfile) =>
      profile.lookingFor === wanted && isNearby(viewer.city, profile.city)
    const live = relayDeck.filter(
      (profile) =>
        !seen.has(profile.id) && profile.id !== relayUserId && eligible(profile),
    )
    const mocks = MOCK_PROFILES.filter(
      (profile) => !seen.has(profile.id) && eligible(profile),
    )
    return [...live, ...mocks]
  }, [
    relayDeck,
    relayUserId,
    sessionUnlocked,
    state.likes,
    state.passes,
    state.profile,
  ])

  const matchProfiles = useMemo(() => {
    if (!sessionUnlocked) return []
    const live = state.matches
      .filter((id) => isLiveRelayId(id))
      .map((id) => liveProfiles[id])
      .filter((profile): profile is UserProfile => Boolean(profile))
    const mocks = MOCK_PROFILES.filter((p) => state.matches.includes(p.id))
    return [...live, ...mocks]
  }, [liveProfiles, sessionUnlocked, state.matches])

  const getMatchProfile = useCallback(
    (id: string) => {
      if (!sessionUnlocked) return null
      if (isLiveRelayId(id)) return liveProfiles[id] ?? null
      return MOCK_PROFILES.find((p) => p.id === id) ?? null
    },
    [liveProfiles, sessionUnlocked],
  )

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  )

  const isPremium = sessionUnlocked && state.membership === 'premium'
  const messagesRemaining = !sessionUnlocked
    ? 0
    : isPremium
      ? null
      : remainingFreeMessages(state)
  const canStartCall = isPremium

  const value = useMemo(
    () => ({
      state: sessionUnlocked ? state : LOCKED_STATE,
      profile: sessionUnlocked ? state.profile : null,
      saveProfile,
      likeProfile,
      passProfile,
      likeBack,
      resetApp,
      lockSession,
      signup,
      login,
      discoverQueue,
      matchProfiles,
      incomingLikes: sessionUnlocked ? incomingLikes : [],
      relayProfile: sessionUnlocked ? relayProfile : null,
      incomingLikeNotice: sessionUnlocked ? incomingLikeNotice : null,
      dismissIncomingLikeNotice,
      getMatchProfile,
      conversations: sessionUnlocked ? conversations : [],
      getConversation,
      openOrCreateChat,
      pullRelayThread,
      sendMessage,
      markChatRead,
      totalUnread: sessionUnlocked ? totalUnread : 0,
      chatReady: sessionUnlocked && chatReady,
      storageReady,
      sessionUnlocked,
      hasAccount,
      hasExistingVault,
      keyError,
      persistError,
      clearPersistError: () => setPersistError(null),
      isPremium,
      messagesRemaining,
      upgradeToPremium,
      canStartCall,
    }),
    [
      state,
      saveProfile,
      likeProfile,
      passProfile,
      likeBack,
      resetApp,
      lockSession,
      signup,
      login,
      discoverQueue,
      matchProfiles,
      incomingLikes,
      relayProfile,
      incomingLikeNotice,
      dismissIncomingLikeNotice,
      getMatchProfile,
      conversations,
      getConversation,
      openOrCreateChat,
      pullRelayThread,
      sendMessage,
      markChatRead,
      totalUnread,
      chatReady,
      storageReady,
      sessionUnlocked,
      hasAccount,
      hasExistingVault,
      keyError,
      persistError,
      isPremium,
      messagesRemaining,
      upgradeToPremium,
      canStartCall,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
