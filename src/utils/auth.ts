/**
 * Local passphrase gate for this browser. This is not a server account:
 * the passphrase never leaves the device.
 *
 * Unlocking the vault requires unwrapping the stored master key with a
 * passphrase-derived KEK. A legacy salted PBKDF2 hash may still exist for
 * one-time migration of older vaults; it cannot decrypt data by itself.
 */

import { base64ToBuffer } from './crypto'

const AUTH_STORAGE_KEY = 'flatmatch_auth_v1'
const HASH_BITS = 256

export const MIN_PASSPHRASE_LENGTH = 10
export const MAX_PASSPHRASE_LENGTH = 128

export interface AuthRecord {
  v: 1
  kdf: 'PBKDF2-SHA256'
  iterations: number
  salt: string
  hash: string
}

export class AuthRecordCorruptError extends Error {
  constructor() {
    super(
      'The stored passphrase record is unreadable. Reset app data to create a new local passphrase.',
    )
    this.name = 'AuthRecordCorruptError'
  }
}

function utf8(value: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function parseAuthRecord(value: unknown): AuthRecord | null {
  if (!isRecord(value) || value.v !== 1) return null
  if (value.kdf !== 'PBKDF2-SHA256') return null
  if (typeof value.iterations !== 'number' || !Number.isInteger(value.iterations)) {
    return null
  }
  if (value.iterations < 100_000 || value.iterations > 5_000_000) return null
  if (typeof value.salt !== 'string' || !value.salt) return null
  if (typeof value.hash !== 'string' || !value.hash) return null
  try {
    const salt = new Uint8Array(base64ToBuffer(value.salt))
    const hash = new Uint8Array(base64ToBuffer(value.hash))
    if (salt.length < 16 || hash.length !== 32) return null
  } catch {
    return null
  }
  return {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: value.iterations,
    salt: value.salt,
    hash: value.hash,
  }
}

export function readAuthRecord(): AuthRecord | null {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY)
  if (raw === null) return null
  try {
    const parsed = parseAuthRecord(JSON.parse(raw) as unknown)
    if (!parsed) throw new AuthRecordCorruptError()
    return parsed
  } catch (err) {
    if (err instanceof AuthRecordCorruptError) throw err
    throw new AuthRecordCorruptError()
  }
}

export function hasLegacyAuthRecord(): boolean {
  return localStorage.getItem(AUTH_STORAGE_KEY) !== null
}

export function passphraseIssue(passphrase: string): string | null {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    return `Use at least ${MIN_PASSPHRASE_LENGTH} characters.`
  }
  if (passphrase.length > MAX_PASSPHRASE_LENGTH) {
    return `Use at most ${MAX_PASSPHRASE_LENGTH} characters.`
  }
  return null
}

async function deriveHash(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const material = await crypto.subtle.importKey(
    'raw',
    utf8(passphrase),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations,
    },
    material,
    HASH_BITS,
  )
  return new Uint8Array(bits)
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!
  }
  return diff === 0
}

/**
 * Legacy hash check used only to authorize one-time migration of a pre-wrap vault.
 * A replaced hash still cannot unwrap a passphrase-wrapped master key.
 */
export async function verifyLegacyPassphrase(passphrase: string): Promise<boolean> {
  const record = readAuthRecord()
  if (!record) return false
  const salt = new Uint8Array(base64ToBuffer(record.salt))
  const expected = new Uint8Array(base64ToBuffer(record.hash))
  const actual = await deriveHash(passphrase, salt, record.iterations)
  return timingSafeEqual(actual, expected)
}

export function clearLocalAccount(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY)
}
