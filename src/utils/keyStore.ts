/**
 * Persist the user master key only as a passphrase-wrapped blob in IndexedDB.
 * Legacy extractable JWKs in localStorage are captured once into memory, then
 * deleted immediately and never written back. A live CryptoKey in IndexedDB is
 * captured into memory and removed from disk before unlock; it is rewritten
 * only as a passphrase-wrapped blob after a successful unlock.
 * A leftover quarantine CryptoKey is likewise captured into memory and deleted
 * from IndexedDB. It is never written back. If IndexedDB cannot hold the
 * wrapped blob, fail closed.
 */

import {
  base64ToBuffer,
  bufferToBase64,
  derivePassphraseKek,
  generateWrappableMasterKey,
  importLegacyMasterKeyJwk,
  importMasterKeyNonExtractable,
  KDF_SALT_BYTES,
  MasterKeyCorruptError,
  MasterKeyMissingError,
  MasterKeyStorageError,
  PassphraseUnwrapError,
  PBKDF2_ITERATIONS,
  PBKDF2_MAX_ITERATIONS,
  PBKDF2_MIN_ITERATIONS,
  randomSalt,
  unwrapMasterKeyWithKek,
  wrapMasterKeyWithKek,
  type EncryptedPayload,
} from './crypto'

export const LEGACY_MASTER_KEY_STORAGE = 'flatmatch_master_key_v1'

const DB_NAME = 'flatmatch-keystore'
const DB_VERSION = 1
const STORE_NAME = 'keys'
const MASTER_KEY_ID = 'master'
const QUARANTINE_KEY_ID = 'quarantine'

export const QUARANTINE_STORAGE_KEY = 'flatmatch_plaintext_quarantine_v1'

const STATE_KEYS = [
  'flatmatch_state_v3',
  'flatmatch_state_v2',
  'flatmatch_state_v1',
  'flatmatch_state_v3_quarantine',
  'flatmatch_state_v2_quarantine',
  'flatmatch_state_v1_quarantine',
  QUARANTINE_STORAGE_KEY,
]

export interface WrappedMasterRecord {
  v: 1
  kdf: 'PBKDF2-SHA256'
  iterations: number
  salt: string
  wrap: 'AES-GCM'
  iv: string
  ciphertext: string
}

export type StoredMaster =
  | { kind: 'none' }
  | { kind: 'wrapped'; record: WrappedMasterRecord }
  | { kind: 'legacy-live'; key: CryptoKey }

let dbPromise: Promise<IDBDatabase> | null = null
let pendingLegacyJwk: JsonWebKey | null = null
let legacyJwkCaptureDone = false
let legacyJwkWasCorrupt = false
let pendingLegacyLiveKey: CryptoKey | null = null
let pendingLegacyQuarantineKey: CryptoKey | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new MasterKeyStorageError())
  })
}

function openKeyDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null
      reject(new MasterKeyStorageError())
      return
    }

    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch {
      dbPromise = null
      reject(new MasterKeyStorageError())
      return
    }

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onclose = () => {
        dbPromise = null
      }
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }
    request.onerror = () => {
      dbPromise = null
      reject(new MasterKeyStorageError())
    }
    request.onblocked = () => {
      dbPromise = null
      reject(new MasterKeyStorageError())
    }
  })

  return dbPromise
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openKeyDb()
  try {
    const tx = db.transaction(STORE_NAME, mode)
    const result = await idbRequest(run(tx.objectStore(STORE_NAME)))
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new MasterKeyStorageError())
      tx.onabort = () => reject(tx.error ?? new MasterKeyStorageError())
    })
    return result
  } catch (err) {
    if (
      err instanceof MasterKeyCorruptError ||
      err instanceof MasterKeyMissingError ||
      err instanceof MasterKeyStorageError ||
      err instanceof PassphraseUnwrapError
    ) {
      throw err
    }
    throw new MasterKeyStorageError()
  }
}

export function hasPersistedVaultData(): boolean {
  if (typeof localStorage === 'undefined') return false
  if (localStorage.getItem(LEGACY_MASTER_KEY_STORAGE) !== null) return true
  return STATE_KEYS.some((key) => localStorage.getItem(key) !== null)
}

export function parseWrappedMasterRecord(value: unknown): WrappedMasterRecord | null {
  if (!isRecord(value) || value.v !== 1) return null
  if (value.kdf !== 'PBKDF2-SHA256') return null
  if (value.wrap !== 'AES-GCM') return null
  if (typeof value.iterations !== 'number' || !Number.isInteger(value.iterations)) {
    return null
  }
  if (
    value.iterations < PBKDF2_MIN_ITERATIONS ||
    value.iterations > PBKDF2_MAX_ITERATIONS
  ) {
    return null
  }
  if (typeof value.salt !== 'string' || !value.salt) return null
  if (typeof value.iv !== 'string' || !value.iv) return null
  if (typeof value.ciphertext !== 'string' || !value.ciphertext) return null
  try {
    const salt = new Uint8Array(base64ToBuffer(value.salt))
    const iv = new Uint8Array(base64ToBuffer(value.iv))
    const ciphertext = new Uint8Array(base64ToBuffer(value.ciphertext))
    if (salt.length < KDF_SALT_BYTES) return null
    if (iv.length !== 12) return null
    if (ciphertext.length < 32) return null
  } catch {
    return null
  }
  return {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: value.iterations,
    salt: value.salt,
    wrap: 'AES-GCM',
    iv: value.iv,
    ciphertext: value.ciphertext,
  }
}

/**
 * Read a legacy localStorage JWK into memory once, then delete the entry.
 * Reloading before unlock does not restore the JWK.
 */
export function captureAndRemoveLegacyJwk(): void {
  if (typeof localStorage === 'undefined') return
  const raw = localStorage.getItem(LEGACY_MASTER_KEY_STORAGE)
  localStorage.removeItem(LEGACY_MASTER_KEY_STORAGE)
  if (legacyJwkCaptureDone) return
  legacyJwkCaptureDone = true
  pendingLegacyJwk = null
  legacyJwkWasCorrupt = false
  if (raw === null) return
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      legacyJwkWasCorrupt = true
      return
    }
    pendingLegacyJwk = parsed as JsonWebKey
  } catch {
    legacyJwkWasCorrupt = true
  }
}

export function pendingLegacyJwkPresent(): boolean {
  return pendingLegacyJwk !== null
}

export function legacyJwkCorruptOnCapture(): boolean {
  return legacyJwkWasCorrupt
}

export function wipePendingLegacyJwk(): void {
  pendingLegacyJwk = null
}

function peekPendingLegacyJwk(): JsonWebKey | null {
  return pendingLegacyJwk
}

function isLiveMasterCryptoKey(value: unknown): value is CryptoKey {
  if (!(value instanceof CryptoKey)) return false
  if (value.type !== 'secret') return false
  const algo = value.algorithm as AesKeyAlgorithm
  if (algo?.name !== 'AES-KW') return false
  return value.usages.includes('unwrapKey')
}

function isQuarantineCryptoKey(value: unknown): value is CryptoKey {
  if (!(value instanceof CryptoKey)) return false
  if (value.type !== 'secret') return false
  if (value.extractable) return false
  const algo = value.algorithm as AesKeyAlgorithm
  if (algo?.name !== 'AES-GCM' || algo.length !== 256) return false
  return value.usages.includes('encrypt') && value.usages.includes('decrypt')
}

async function deleteStoreId(id: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(id))
}

async function readStoreId(id: string): Promise<unknown> {
  return withStore('readonly', (store) => store.get(id))
}

/**
 * A pre-upgrade live IndexedDB CryptoKey is usable without the passphrase.
 * Capture it in memory and delete it from disk before the locked UI appears.
 */
export async function captureAndRemoveLegacyLiveMaster(): Promise<void> {
  const value = await readStoreId(MASTER_KEY_ID)
  if (value === undefined || value === null) return
  if (!isLiveMasterCryptoKey(value)) return

  pendingLegacyLiveKey = value
  await deleteStoreId(MASTER_KEY_ID)
  const remaining = await readStoreId(MASTER_KEY_ID)
  if (isLiveMasterCryptoKey(remaining)) {
    throw new MasterKeyStorageError()
  }
}

export function pendingLegacyLiveKeyPresent(): boolean {
  return pendingLegacyLiveKey !== null
}

export function peekPendingLegacyLiveKey(): CryptoKey | null {
  return pendingLegacyLiveKey
}

export function wipePendingLegacyLiveKey(): void {
  pendingLegacyLiveKey = null
}

async function importQuarantineKeyNonExtractable(source: CryptoKey): Promise<CryptoKey> {
  if (!source.extractable) {
    if (!isQuarantineCryptoKey(source)) {
      throw new MasterKeyCorruptError()
    }
    return source
  }
  const raw = await crypto.subtle.exportKey('raw', source)
  try {
    return await crypto.subtle.importKey(
      'raw',
      raw,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
  } finally {
    new Uint8Array(raw).fill(0)
  }
}

async function quarantineKeyPresentOnDisk(): Promise<boolean> {
  const remaining = await readStoreId(QUARANTINE_KEY_ID)
  return remaining !== undefined && remaining !== null
}

/**
 * A pre-upgrade quarantine CryptoKey is usable without the passphrase.
 * Capture it in memory and delete it from disk before the locked UI appears.
 * The key is never written back to IndexedDB or localStorage.
 */
export async function captureAndRemoveLegacyQuarantineKey(): Promise<void> {
  const value = await readStoreId(QUARANTINE_KEY_ID)
  if (value === undefined || value === null) return

  await deleteStoreId(QUARANTINE_KEY_ID)
  if (await quarantineKeyPresentOnDisk()) {
    throw new MasterKeyStorageError()
  }

  if (!(value instanceof CryptoKey)) {
    pendingLegacyQuarantineKey = null
    return
  }

  try {
    pendingLegacyQuarantineKey = await importQuarantineKeyNonExtractable(value)
  } catch {
    pendingLegacyQuarantineKey = null
  }
}

export function peekPendingLegacyQuarantineKey(): CryptoKey | null {
  return pendingLegacyQuarantineKey
}

export function wipePendingLegacyQuarantineKey(): void {
  pendingLegacyQuarantineKey = null
}

export async function deleteQuarantineKeyFromDisk(): Promise<void> {
  try {
    await deleteStoreId(QUARANTINE_KEY_ID)
  } catch (err) {
    if (err instanceof MasterKeyStorageError) throw err
    throw new MasterKeyStorageError()
  }
  if (await quarantineKeyPresentOnDisk()) {
    throw new MasterKeyStorageError()
  }
}

export async function clearQuarantineKey(): Promise<void> {
  wipePendingLegacyQuarantineKey()
  await deleteQuarantineKeyFromDisk()
}

export async function readStoredMaster(): Promise<StoredMaster> {
  const value = await readStoreId(MASTER_KEY_ID)
  if (value === undefined || value === null) return { kind: 'none' }
  if (isLiveMasterCryptoKey(value)) {
    return { kind: 'legacy-live', key: value }
  }
  const record = parseWrappedMasterRecord(value)
  if (!record) {
    throw new MasterKeyCorruptError()
  }
  return { kind: 'wrapped', record }
}

async function writeWrappedMasterRecord(record: WrappedMasterRecord): Promise<void> {
  const parsed = parseWrappedMasterRecord(record)
  if (!parsed) {
    throw new MasterKeyCorruptError()
  }
  try {
    await withStore('readwrite', (store) => store.put(parsed, MASTER_KEY_ID))
  } catch (err) {
    if (err instanceof MasterKeyCorruptError) throw err
    throw new MasterKeyStorageError()
  }

  const roundTrip = await readStoredMaster()
  if (roundTrip.kind !== 'wrapped') {
    throw new MasterKeyStorageError()
  }
}

async function createWrappedMaster(passphrase: string): Promise<{
  masterKey: CryptoKey
  record: WrappedMasterRecord
}> {
  const salt = randomSalt()
  const kek = await derivePassphraseKek(passphrase, salt, PBKDF2_ITERATIONS)
  const wrappable = await generateWrappableMasterKey()
  const wrapped = await wrapMasterKeyWithKek(kek, wrappable)
  const masterKey = await importMasterKeyNonExtractable(wrappable)
  const record: WrappedMasterRecord = {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bufferToBase64(salt.buffer),
    wrap: 'AES-GCM',
    iv: wrapped.iv,
    ciphertext: wrapped.ciphertext,
  }
  return { masterKey, record }
}

async function wrapExistingExtractableMaster(
  passphrase: string,
  extractableMaster: CryptoKey,
): Promise<{ masterKey: CryptoKey; record: WrappedMasterRecord }> {
  const salt = randomSalt()
  const kek = await derivePassphraseKek(passphrase, salt, PBKDF2_ITERATIONS)
  const wrapped = await wrapMasterKeyWithKek(kek, extractableMaster)
  const masterKey = await importMasterKeyNonExtractable(extractableMaster)
  const record: WrappedMasterRecord = {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bufferToBase64(salt.buffer),
    wrap: 'AES-GCM',
    iv: wrapped.iv,
    ciphertext: wrapped.ciphertext,
  }
  return { masterKey, record }
}

export async function unwrapStoredMaster(
  passphrase: string,
  record: WrappedMasterRecord,
): Promise<CryptoKey> {
  const salt = new Uint8Array(base64ToBuffer(record.salt))
  const kek = await derivePassphraseKek(passphrase, salt, record.iterations)
  const payload: EncryptedPayload = {
    ciphertext: record.ciphertext,
    iv: record.iv,
  }
  return unwrapMasterKeyWithKek(kek, payload)
}

export interface UnlockMasterResult {
  masterKey: CryptoKey
  /** True when a new wrapped master was created and the vault must be written under it. */
  createdNewVault: boolean
  /** True when a legacy live CryptoKey must re-encrypt the vault under a new master. */
  rekeyFromLegacyLive: boolean
  legacyLiveKey: CryptoKey | null
  /** Persist the wrapped record after vault migration/rekey succeeds. */
  pendingWrap: WrappedMasterRecord | null
}

/**
 * Unlock or create the master key. Access requires unwrapping with the passphrase.
 * Never mints a replacement key over existing ciphertext.
 */
export async function unlockMasterWithPassphrase(options: {
  passphrase: string
  mode: 'signup' | 'login'
  legacyPassphraseOk: boolean
}): Promise<UnlockMasterResult> {
  captureAndRemoveLegacyJwk()
  await captureAndRemoveLegacyLiveMaster()
  const stored = await readStoredMaster()
  const pendingLive = peekPendingLegacyLiveKey()
  const vaultPresent =
    hasPersistedVaultData() ||
    pendingLegacyJwkPresent() ||
    pendingLegacyLiveKeyPresent() ||
    stored.kind !== 'none'

  if (stored.kind === 'wrapped') {
    if (pendingLegacyJwkPresent()) {
      wipePendingLegacyJwk()
    }
    wipePendingLegacyLiveKey()
    const masterKey = await unwrapStoredMaster(options.passphrase, stored.record)
    return {
      masterKey,
      createdNewVault: false,
      rekeyFromLegacyLive: false,
      legacyLiveKey: null,
      pendingWrap: null,
    }
  }

  if (options.mode === 'signup') {
    if (vaultPresent) {
      throw new Error(
        'This device already has encrypted FlatMatch data. Unlock with the original passphrase, or reset app data.',
      )
    }
    const created = await createWrappedMaster(options.passphrase)
    await writeWrappedMasterRecord(created.record)
    return {
      masterKey: created.masterKey,
      createdNewVault: true,
      rekeyFromLegacyLive: false,
      legacyLiveKey: null,
      pendingWrap: null,
    }
  }

  if (!options.legacyPassphraseOk) {
    throw new PassphraseUnwrapError()
  }

  if (legacyJwkWasCorrupt && stored.kind === 'none') {
    throw new MasterKeyCorruptError()
  }

  if (pendingLegacyJwkPresent()) {
    const jwk = peekPendingLegacyJwk()
    if (!jwk) throw new MasterKeyMissingError()
    let extractable: CryptoKey
    try {
      extractable = await importLegacyMasterKeyJwk(jwk, true)
    } catch {
      throw new MasterKeyCorruptError()
    }
    const wrapped = await wrapExistingExtractableMaster(
      options.passphrase,
      extractable,
    )
    return {
      masterKey: wrapped.masterKey,
      createdNewVault: false,
      rekeyFromLegacyLive: false,
      legacyLiveKey: null,
      pendingWrap: wrapped.record,
    }
  }

  const liveKey =
    pendingLive ?? (stored.kind === 'legacy-live' ? stored.key : null)
  if (liveKey) {
    const created = await createWrappedMaster(options.passphrase)
    return {
      masterKey: created.masterKey,
      createdNewVault: false,
      rekeyFromLegacyLive: true,
      legacyLiveKey: liveKey,
      pendingWrap: created.record,
    }
  }

  if (vaultPresent) {
    throw new MasterKeyMissingError()
  }

  throw new MasterKeyMissingError()
}

export async function persistPendingWrap(
  record: WrappedMasterRecord | null,
): Promise<void> {
  if (!record) return
  await writeWrappedMasterRecord(record)
  wipePendingLegacyJwk()
  wipePendingLegacyLiveKey()
}

export async function clearMasterKey(): Promise<void> {
  wipePendingLegacyJwk()
  wipePendingLegacyLiveKey()
  wipePendingLegacyQuarantineKey()
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LEGACY_MASTER_KEY_STORAGE)
  }
  try {
    await withStore('readwrite', (store) => store.delete(MASTER_KEY_ID))
  } catch (err) {
    if (err instanceof MasterKeyStorageError) throw err
    throw new MasterKeyStorageError()
  }
}
