/**
 * Client-side encryption-at-rest helpers (Web Crypto API).
 *
 * Model: one user master key (AES-KW) wraps per-record AES-GCM keys.
 * Message bodies and other private fields are encrypted in the browser
 * before they are written to localStorage. Plaintext exists only in memory
 * after the local passphrase session is unlocked.
 *
 * The master key is persisted only as a passphrase-wrapped blob. A
 * passphrase-derived KEK (PBKDF2) unwraps it to a non-extractable CryptoKey
 * that lives in memory for the unlocked session.
 */

const TEXT_ENCODER = new TextEncoder()
const TEXT_DECODER = new TextDecoder()

export type Base64String = string

export const PBKDF2_ITERATIONS = 600_000
export const PBKDF2_MIN_ITERATIONS = 100_000
export const PBKDF2_MAX_ITERATIONS = 5_000_000
export const KDF_SALT_BYTES = 16
export const MASTER_WRAP_AAD = 'flatmatch:master-wrap:v1'

export interface EncryptedPayload {
  ciphertext: Base64String
  iv: Base64String
}

export class MasterKeyCorruptError extends Error {
  constructor() {
    super(
      'The stored encryption key is unreadable. Reset app data to create a new key.',
    )
    this.name = 'MasterKeyCorruptError'
  }
}

export class MasterKeyMissingError extends Error {
  constructor() {
    super(
      'Encrypted data is present but the encryption key is missing. Reset app data to continue. Existing chats cannot be recovered without the original key.',
    )
    this.name = 'MasterKeyMissingError'
  }
}

export class MasterKeyStorageError extends Error {
  constructor() {
    super(
      'This browser cannot store the encryption key in IndexedDB. FlatMatch will not fall back to storing the key in localStorage.',
    )
    this.name = 'MasterKeyStorageError'
  }
}

export class PassphraseUnwrapError extends Error {
  constructor() {
    super('Incorrect passphrase.')
    this.name = 'PassphraseUnwrapError'
  }
}

function utf8(value: string): Uint8Array<ArrayBuffer> {
  return TEXT_ENCODER.encode(value)
}

export function profileAad(): Uint8Array<ArrayBuffer> {
  return utf8('flatmatch:profile:v2')
}

export function activityAad(): Uint8Array<ArrayBuffer> {
  return utf8('flatmatch:activity:v3')
}

export function conversationMetaAad(wrappedKey: string): Uint8Array<ArrayBuffer> {
  return utf8(`flatmatch:convo-meta:v2:${wrappedKey}`)
}

export function messageAad(
  matchId: string,
  messageId: string,
  senderId: string,
): Uint8Array<ArrayBuffer> {
  return utf8(JSON.stringify({ matchId, messageId, senderId }))
}

function masterWrapAad(): Uint8Array<ArrayBuffer> {
  return utf8(MASTER_WRAP_AAD)
}

export function bufferToBase64(buffer: ArrayBuffer): Base64String {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary)
}

export function base64ToBuffer(base64: Base64String): ArrayBuffer {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

export function randomSalt(bytes = KDF_SALT_BYTES): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(bytes))
}

export async function derivePassphraseKek(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    utf8(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations,
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function importLegacyMasterKeyJwk(
  jwk: JsonWebKey,
  extractable = false,
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'AES-KW', length: 256 },
    extractable,
    ['wrapKey', 'unwrapKey'],
  )
}

export async function generateWrappableMasterKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-KW', length: 256 },
    true,
    ['wrapKey', 'unwrapKey'],
  )
}

export async function importMasterKeyRaw(
  raw: ArrayBuffer,
  extractable: boolean,
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'AES-KW', length: 256 },
    extractable,
    ['wrapKey', 'unwrapKey'],
  )
}

export async function importMasterKeyNonExtractable(
  source: CryptoKey,
): Promise<CryptoKey> {
  if (!source.extractable) {
    if (!isUsableMasterKey(source)) {
      throw new MasterKeyCorruptError()
    }
    return source
  }
  const raw = await crypto.subtle.exportKey('raw', source)
  try {
    return await importMasterKeyRaw(raw, false)
  } finally {
    new Uint8Array(raw).fill(0)
  }
}

export function isUsableMasterKey(value: unknown): value is CryptoKey {
  if (!(value instanceof CryptoKey)) return false
  if (value.type !== 'secret') return false
  if (value.extractable) return false
  const algo = value.algorithm as AesKeyAlgorithm
  if (algo.name !== 'AES-KW' || algo.length !== 256) return false
  return value.usages.includes('wrapKey') && value.usages.includes('unwrapKey')
}

export async function wrapMasterKeyWithKek(
  kek: CryptoKey,
  masterKey: CryptoKey,
): Promise<EncryptedPayload> {
  if (!masterKey.extractable) {
    throw new MasterKeyCorruptError()
  }
  const raw = await crypto.subtle.exportKey('raw', masterKey)
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: masterWrapAad() },
      kek,
      raw,
    )
    return {
      ciphertext: bufferToBase64(ciphertext),
      iv: bufferToBase64(iv.buffer),
    }
  } finally {
    new Uint8Array(raw).fill(0)
  }
}

export async function unwrapMasterKeyWithKek(
  kek: CryptoKey,
  payload: EncryptedPayload,
): Promise<CryptoKey> {
  try {
    const raw = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: new Uint8Array(base64ToBuffer(payload.iv)),
        additionalData: masterWrapAad(),
      },
      kek,
      base64ToBuffer(payload.ciphertext),
    )
    try {
      return await importMasterKeyRaw(raw, false)
    } finally {
      new Uint8Array(raw).fill(0)
    }
  } catch {
    throw new PassphraseUnwrapError()
  }
}

export async function generateConversationKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
}

/** Wrap an AES-GCM key with the master key (AES-KW). */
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
  additionalData: Uint8Array<ArrayBuffer>,
): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData },
    conversationKey,
    utf8(plaintext),
  )
  return {
    ciphertext: bufferToBase64(ciphertext),
    iv: bufferToBase64(iv.buffer),
  }
}

export async function decryptText(
  conversationKey: CryptoKey,
  payload: EncryptedPayload,
  additionalData: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(base64ToBuffer(payload.iv)),
      additionalData,
    },
    conversationKey,
    base64ToBuffer(payload.ciphertext),
  )
  return TEXT_DECODER.decode(decrypted)
}

/** Decrypt a legacy v1 payload that was sealed without additional authenticated data. */
export async function decryptTextLegacy(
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
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
