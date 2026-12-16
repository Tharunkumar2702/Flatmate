/**
 * Client-side E2E encryption helpers (Web Crypto API).
 *
 * Model: one user master key (AES-KW) wraps per-conversation keys.
 * Message bodies are encrypted with the conversation key (AES-GCM).
 * Keys and ciphertext live in localStorage; plaintext exists only in memory.
 */

const MASTER_KEY_STORAGE = 'flatmatch_master_key_v1'
const TEXT_ENCODER = new TextEncoder()
const TEXT_DECODER = new TextDecoder()

export type Base64String = string

export interface EncryptedPayload {
  ciphertext: Base64String
  iv: Base64String
}

function bufferToBase64(buffer: ArrayBuffer): Base64String {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary)
}

function base64ToBuffer(base64: Base64String): ArrayBuffer {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

async function importMasterKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'AES-KW', length: 256 },
    true,
    ['wrapKey', 'unwrapKey'],
  )
}

async function generateMasterKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-KW', length: 256 },
    true,
    ['wrapKey', 'unwrapKey'],
  )
}

/** Load or create the user master key (AES-KW JWK in localStorage). */
export async function ensureMasterKey(): Promise<CryptoKey> {
  const existing = localStorage.getItem(MASTER_KEY_STORAGE)
  if (existing) {
    try {
      const jwk = JSON.parse(existing) as JsonWebKey
      return await importMasterKey(jwk)
    } catch {
      localStorage.removeItem(MASTER_KEY_STORAGE)
    }
  }

  const key = await generateMasterKey()
  const jwk = await crypto.subtle.exportKey('jwk', key)
  localStorage.setItem(MASTER_KEY_STORAGE, JSON.stringify(jwk))
  return key
}

export function clearMasterKey(): void {
  localStorage.removeItem(MASTER_KEY_STORAGE)
}

export async function generateConversationKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
}

/** Wrap a conversation AES-GCM key with the master key (AES-KW). */
export async function wrapConversationKey(
  masterKey: CryptoKey,
  conversationKey: CryptoKey,
): Promise<Base64String> {
  const wrapped = await crypto.subtle.wrapKey('raw', conversationKey, masterKey, {
    name: 'AES-KW',
  })
  return bufferToBase64(wrapped)
}

export async function unwrapConversationKey(
  masterKey: CryptoKey,
  wrappedKey: Base64String,
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    'raw',
    base64ToBuffer(wrappedKey),
    masterKey,
    { name: 'AES-KW' },
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptText(
  conversationKey: CryptoKey,
  plaintext: string,
): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    conversationKey,
    TEXT_ENCODER.encode(plaintext),
  )
  return {
    ciphertext: bufferToBase64(ciphertext),
    iv: bufferToBase64(iv.buffer),
  }
}

export async function decryptText(
  conversationKey: CryptoKey,
  payload: EncryptedPayload,
): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(base64ToBuffer(payload.iv)) },
    conversationKey,
    base64ToBuffer(payload.ciphertext),
  )
  return TEXT_DECODER.decode(decrypted)
}

export function createMessageId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}
