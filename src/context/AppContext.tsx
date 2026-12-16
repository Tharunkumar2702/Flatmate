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
import { getMockReplies } from '../utils/chatReplies'
import {
  createMessageId,
  decryptText,
  encryptText,
  ensureMasterKey,
  generateConversationKey,
  unwrapConversationKey,
  wrapConversationKey,
} from '../utils/crypto'
import { loadState, saveState, clearState, defaultState } from '../utils/storage'

const ME_SENDER = 'me'

interface AppContextValue {
  state: AppState
  profile: UserProfile | null
  saveProfile: (profile: UserProfile, completeOnboarding?: boolean) => void
  likeProfile: (id: string) => { matched: boolean }
  passProfile: (id: string) => void
  resetApp: () => void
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
}

const AppContext = createContext<AppContextValue | null>(null)

async function decryptConversation(
  masterKey: CryptoKey,
  stored: StoredConversation,
): Promise<ConversationView> {
  const convoKey = await unwrapConversationKey(masterKey, stored.wrappedKey)
  const messages: DecryptedMessage[] = []

  for (const msg of stored.messages) {
    try {
      const body = await decryptText(convoKey, {
        ciphertext: msg.ciphertext,
        iv: msg.iv,
      })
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
  const [state, setState] = useState<AppState>(() => loadState())
  const [conversations, setConversations] = useState<ConversationView[]>([])
  const [chatReady, setChatReady] = useState(false)
  const masterKeyRef = useRef<CryptoKey | null>(null)
  const stateRef = useRef(state)
  const replyTimers = useRef<Map<string, number>>(new Map())

  stateRef.current = state

  const commit = useCallback((next: AppState) => {
    stateRef.current = next
    saveState(next)
    setState(next)
  }, [])

  const refreshConversations = useCallback(
    async (conversationsStored: StoredConversation[]) => {
      const master = masterKeyRef.current
      if (!master) {
        setConversations([])
        return
      }
      const views = await Promise.all(
        conversationsStored.map((c) => decryptConversation(master, c)),
      )
      views.sort((a, b) => b.updatedAt - a.updatedAt)
      setConversations(views)
    },
    [],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const key = await ensureMasterKey()
        if (cancelled) return
        masterKeyRef.current = key
        await refreshConversations(state.conversations)
        if (!cancelled) setChatReady(true)
      } catch {
        if (!cancelled) setChatReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [state.conversations, refreshConversations])

  useEffect(() => {
    return () => {
      replyTimers.current.forEach((id) => window.clearTimeout(id))
      replyTimers.current.clear()
    }
  }, [])

  const saveProfile = useCallback(
    (profile: UserProfile, completeOnboarding = true) => {
      void ensureMasterKey().then((key) => {
        masterKeyRef.current = key
      })
      const prev = stateRef.current
      commit({
        ...prev,
        profile,
        onboardingComplete: completeOnboarding
          ? true
          : prev.onboardingComplete,
      })
    },
    [commit],
  )

  const likeProfile = useCallback(
    (id: string) => {
      const prev = stateRef.current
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
      const prev = stateRef.current
      if (prev.likes.includes(id) || prev.passes.includes(id)) return
      commit({ ...prev, passes: [...prev.passes, id] })
    },
    [commit],
  )

  const resetApp = useCallback(() => {
    replyTimers.current.forEach((id) => window.clearTimeout(id))
    replyTimers.current.clear()
    clearState()
    masterKeyRef.current = null
    setConversations([])
    const next = defaultState()
    stateRef.current = next
    setState(next)
    void ensureMasterKey().then((key) => {
      masterKeyRef.current = key
      setChatReady(true)
    })
  }, [])

  const openOrCreateChat = useCallback(
    async (matchId: string) => {
      const master = masterKeyRef.current ?? (await ensureMasterKey())
      masterKeyRef.current = master

      const prev = stateRef.current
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
      if (latest.conversations.some((c) => c.matchId === matchId)) return

      commit({
        ...latest,
        conversations: [...latest.conversations, nextConvo],
      })
    },
    [commit],
  )

  const appendEncryptedMessage = useCallback(
    (
      matchId: string,
      encrypted: EncryptedStoredMessage,
      extras?: Partial<StoredConversation>,
    ) => {
      const prev = stateRef.current
      if (!prev.conversations.some((c) => c.matchId === matchId)) return

      commit({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.matchId === matchId
            ? {
                ...c,
                ...extras,
                messages: [...c.messages, encrypted],
                updatedAt: encrypted.createdAt,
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
      const timerId = window.setTimeout(() => {
        replyTimers.current.delete(matchId)
        void (async () => {
          const master = masterKeyRef.current ?? (await ensureMasterKey())
          masterKeyRef.current = master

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
            const payload = await encryptText(convoKey, replyBody)
            const encrypted: EncryptedStoredMessage = {
              id: createMessageId(),
              senderId: matchId,
              createdAt: Date.now(),
              ciphertext: payload.ciphertext,
              iv: payload.iv,
            }

            const latest = stateRef.current.conversations.find(
              (c) => c.matchId === matchId,
            )
            if (!latest || latest.mockReplyIndex !== replyIndex) return

            appendEncryptedMessage(matchId, encrypted, {
              mockReplyIndex: replyIndex + 1,
            })
          } catch {
            // ignore encrypt failures for mock replies
          }
        })()
      }, delay)

      replyTimers.current.set(matchId, timerId)
    },
    [appendEncryptedMessage],
  )

  const sendMessage = useCallback(
    async (matchId: string, body: string) => {
      const trimmed = body.trim()
      if (!trimmed) return

      const master = masterKeyRef.current ?? (await ensureMasterKey())
      masterKeyRef.current = master

      await openOrCreateChat(matchId)

      const convo = stateRef.current.conversations.find(
        (c) => c.matchId === matchId,
      )
      if (!convo) throw new Error('Conversation not found')

      const convoKey = await unwrapConversationKey(master, convo.wrappedKey)
      const payload = await encryptText(convoKey, trimmed)
      const encrypted: EncryptedStoredMessage = {
        id: createMessageId(),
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
    [appendEncryptedMessage, openOrCreateChat, scheduleMockReply],
  )

  const markChatRead = useCallback(
    (matchId: string) => {
      const prev = stateRef.current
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
    (matchId: string) =>
      conversations.find((c) => c.matchId === matchId) ?? null,
    [conversations],
  )

  const discoverQueue = useMemo(() => {
    const seen = new Set([...state.likes, ...state.passes])
    return MOCK_PROFILES.filter((p) => !seen.has(p.id))
  }, [state.likes, state.passes])

  const matchProfiles = useMemo(
    () => MOCK_PROFILES.filter((p) => state.matches.includes(p.id)),
    [state.matches],
  )

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  )

  const value = useMemo(
    () => ({
      state,
      profile: state.profile,
      saveProfile,
      likeProfile,
      passProfile,
      resetApp,
      discoverQueue,
      matchProfiles,
      conversations,
      getConversation,
      openOrCreateChat,
      sendMessage,
      markChatRead,
      totalUnread,
      chatReady,
    }),
    [
      state,
      saveProfile,
      likeProfile,
      passProfile,
      resetApp,
      discoverQueue,
      matchProfiles,
      conversations,
      getConversation,
      openOrCreateChat,
      sendMessage,
      markChatRead,
      totalUnread,
      chatReady,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
