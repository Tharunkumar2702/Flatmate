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
import type {
  AppState,
  ConversationView,
  DecryptedMessage,
  EncryptedStoredMessage,
  StoredConversation,
  UserProfile,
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
import { clampChatMessage, parseUserProfile } from '../utils/validate'

const ME_SENDER = 'me'
const LOCKED_STATE: AppState = defaultState()

interface AppContextValue {
  state: AppState
  profile: UserProfile | null
  saveProfile: (profile: UserProfile, completeOnboarding?: boolean) => void
  likeProfile: (id: string) => { matched: boolean }
  passProfile: (id: string) => void
  resetApp: () => Promise<void>
  lockSession: () => void
  signup: (passphrase: string) => Promise<void>
  login: (passphrase: string) => Promise<void>
  discoverQueue: UserProfile[]
  matchProfiles: UserProfile[]
  /** Decrypted conversation previews, newest activity first. */
  conversations: ConversationView[]
  getConversation: (matchId: string) => ConversationView | null
  openOrCreateChat: (matchId: string) => Promise<void>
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
    masterKeyRef.current = null
    hydratedRef.current = false
    sessionUnlockedRef.current = false
    setSessionUnlocked(false)
    setChatReady(false)
    setConversations([])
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
    (id: string) => {
      if (!sessionUnlockedRef.current) return { matched: false }
      const prev = stateRef.current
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
    [commit],
  )

  const passProfile = useCallback(
    (id: string) => {
      if (!sessionUnlockedRef.current) return
      const prev = stateRef.current
      if (!MOCK_PROFILES.some((p) => p.id === id)) return
      if (prev.likes.includes(id) || prev.passes.includes(id)) return
      commit({ ...prev, passes: [...prev.passes, id] })
    },
    [commit],
  )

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

  const openOrCreateChat = useCallback(
    async (matchId: string) => {
      const master = requireUnlockedMaster()
      const epoch = sessionEpochRef.current
      if (!hasCurrentMatch(stateRef.current, matchId)) return

      const prev = stateRef.current
      if (!hasCurrentMatch(prev, matchId)) return
      const existing = prev.conversations.find((c) => c.matchId === matchId)
      if (existing) {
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
        lastReadAt: now,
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

  const appendEncryptedMessage = useCallback(
    (
      matchId: string,
      encrypted: EncryptedStoredMessage,
      extras?: Partial<StoredConversation>,
    ) => {
      if (!sessionUnlockedRef.current) return
      const prev = stateRef.current
      if (!hasCurrentMatch(prev, matchId)) return
      if (!prev.conversations.some((c) => c.matchId === matchId)) return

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
                updatedAt: known.createdAt,
              }
            : c,
        ),
      })
    },
    [commit],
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

      const trimmed = clampChatMessage(body)
      if (!trimmed) return

      await openOrCreateChat(matchId)

      if (!sessionIsLive(epoch)) {
        throw new Error('Unlock with your passphrase to continue.')
      }
      if (!hasCurrentMatch(stateRef.current, matchId)) {
        throw new Error('Chat requires a current match')
      }

      const convo = stateRef.current.conversations.find(
        (c) => c.matchId === matchId,
      )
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

      appendEncryptedMessage(matchId, encrypted, {
        lastReadAt: encrypted.createdAt,
      })
      scheduleMockReply(matchId)
    },
    [appendEncryptedMessage, openOrCreateChat, requireUnlockedMaster, scheduleMockReply, sessionIsLive],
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

  const getConversation = useCallback(
    (matchId: string) => {
      if (!sessionUnlockedRef.current) return null
      if (!hasCurrentMatch(stateRef.current, matchId)) return null
      return conversations.find((c) => c.matchId === matchId) ?? null
    },
    [conversations],
  )

  const discoverQueue = useMemo(() => {
    if (!sessionUnlocked) return []
    const seen = new Set([...state.likes, ...state.passes])
    return MOCK_PROFILES.filter((p) => !seen.has(p.id))
  }, [sessionUnlocked, state.likes, state.passes])

  const matchProfiles = useMemo(() => {
    if (!sessionUnlocked) return []
    return MOCK_PROFILES.filter((p) => state.matches.includes(p.id))
  }, [sessionUnlocked, state.matches])

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  )

  const value = useMemo(
    () => ({
      state: sessionUnlocked ? state : LOCKED_STATE,
      profile: sessionUnlocked ? state.profile : null,
      saveProfile,
      likeProfile,
      passProfile,
      resetApp,
      lockSession,
      signup,
      login,
      discoverQueue,
      matchProfiles,
      conversations: sessionUnlocked ? conversations : [],
      getConversation,
      openOrCreateChat,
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
    }),
    [
      state,
      saveProfile,
      likeProfile,
      passProfile,
      resetApp,
      lockSession,
      signup,
      login,
      discoverQueue,
      matchProfiles,
      conversations,
      getConversation,
      openOrCreateChat,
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
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
