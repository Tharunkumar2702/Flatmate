/**
 * Remove leftover readable vault data from disk before the passphrase session
 * unlocks. Boot cannot use the passphrase, so leftovers are held in memory
 * until a successful unlock, then migrated into the wrapped vault.
 *
 * A live quarantine CryptoKey is never written to IndexedDB or localStorage.
 * If a previous device-bound quarantine key sealed leftovers, boot captures
 * that key into memory, decrypts into memory, and deletes the key from disk.
 * Reloading before unlock fails closed with a reset path instead of restoring
 * readable leftovers or a script-usable key.
 */

import { parseAuthRecord } from './auth'
import { base64ToBuffer, type EncryptedPayload } from './crypto'
import {
  captureAndRemoveLegacyQuarantineKey,
  clearQuarantineKey,
  deleteQuarantineKeyFromDisk,
  peekPendingLegacyQuarantineKey,
  QUARANTINE_STORAGE_KEY,
  wipePendingLegacyQuarantineKey,
} from './keyStore'
import { parseEncryptedPayload } from './validate'

export const STORAGE_KEY_V1 = 'flatmatch_state_v1'
export const STORAGE_KEY_V2 = 'flatmatch_state_v2'
export const STORAGE_KEY_V3 = 'flatmatch_state_v3'
export const AUTH_STORAGE_KEY = 'flatmatch_auth_v1'
export const LEGACY_JWK_STORAGE_KEY = 'flatmatch_master_key_v1'

const LEGACY_PLAINTEXT_QUARANTINE_SUFFIX = '_quarantine'
const QUARANTINE_AAD = new TextEncoder().encode('flatmatch:plaintext-quarantine:v1')

const KNOWN_LEGACY_KEYS = [
  STORAGE_KEY_V1,
  STORAGE_KEY_V2,
  `${STORAGE_KEY_V1}${LEGACY_PLAINTEXT_QUARANTINE_SUFFIX}`,
  `${STORAGE_KEY_V2}${LEGACY_PLAINTEXT_QUARANTINE_SUFFIX}`,
  `${STORAGE_KEY_V3}${LEGACY_PLAINTEXT_QUARANTINE_SUFFIX}`,
]

export class QuarantineError extends Error {
  constructor(
    message = 'Leftover readable data could not be recovered without the original unlock session. Reset app data to continue.',
  ) {
    super(message)
    this.name = 'QuarantineError'
  }
}

interface QuarantineBlob extends EncryptedPayload {
  v: 1
}

interface LegacyQuarantineEnvelope {
  v: 1
  kind: 'flatmatch-plaintext-quarantine'
  blobs: QuarantineBlob[]
}

interface PendingQuarantineMarker {
  v: 2
  kind: 'flatmatch-plaintext-quarantine'
  pending: true
}

export interface BootQuarantineResult {
  failedClosed: boolean
  deletedReadableData: boolean
}

let pendingRecords: Record<string, string> | null = null
let bootPromise: Promise<BootQuarantineResult> | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function listStorageKeys(store: Storage): string[] {
  const keys: string[] = []
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i)
    if (key) keys.push(key)
  }
  return keys
}

function looksLikeEncryptedBlob(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (typeof value.wrappedKey !== 'string' || !value.wrappedKey) return false
  return parseEncryptedPayload(value) !== null
}

function looksLikeEncryptedConversation(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (typeof value.wrappedKey !== 'string' || !value.wrappedKey) return false
  if (!parseEncryptedPayload(value.meta)) return false
  if (!Array.isArray(value.messages)) return false
  for (const item of value.messages) {
    if (!parseEncryptedPayload(item)) return false
    if (isRecord(item) && ('body' in item || 'matchId' in item || 'senderId' in item)) {
      return false
    }
  }
  if ('matchId' in value || 'body' in value) return false
  return true
}

export function isSafeEncryptedV3(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isRecord(parsed) || parsed.v !== 3) return false
    if (parsed.profile !== null && parsed.profile !== undefined) {
      if (!looksLikeEncryptedBlob(parsed.profile)) return false
      if (isRecord(parsed.profile) && ('name' in parsed.profile || 'bio' in parsed.profile)) {
        return false
      }
    }
    if (parsed.activity !== null && parsed.activity !== undefined) {
      if (!looksLikeEncryptedBlob(parsed.activity)) return false
    }
    if (Array.isArray(parsed.likes) || Array.isArray(parsed.matches) || Array.isArray(parsed.passes)) {
      return false
    }
    if (!Array.isArray(parsed.conversations)) return false
    for (const item of parsed.conversations) {
      if (!looksLikeEncryptedConversation(item)) return false
    }
    return true
  } catch {
    return false
  }
}

function isSafeAuthRecord(raw: string): boolean {
  try {
    return parseAuthRecord(JSON.parse(raw) as unknown) !== null
  } catch {
    return false
  }
}

function parseLegacyQuarantineEnvelope(raw: string): LegacyQuarantineEnvelope | null {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isRecord(parsed) || parsed.v !== 1) return null
    if (parsed.kind !== 'flatmatch-plaintext-quarantine') return null
    if (!Array.isArray(parsed.blobs) || parsed.blobs.length === 0) return null
    const blobs: QuarantineBlob[] = []
    for (const item of parsed.blobs) {
      const payload = parseEncryptedPayload(item)
      if (!payload || !isRecord(item) || item.v !== 1) return null
      blobs.push({ v: 1, ...payload })
    }
    return { v: 1, kind: 'flatmatch-plaintext-quarantine', blobs }
  } catch {
    return null
  }
}

function parsePendingQuarantineMarker(raw: string): PendingQuarantineMarker | null {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isRecord(parsed) || parsed.v !== 2) return null
    if (parsed.kind !== 'flatmatch-plaintext-quarantine') return null
    if (parsed.pending !== true) return null
    if ('records' in parsed || 'blobs' in parsed || 'profile' in parsed) return null
    if ('name' in parsed || 'bio' in parsed || 'body' in parsed) return null
    return { v: 2, kind: 'flatmatch-plaintext-quarantine', pending: true }
  } catch {
    return null
  }
}

function isSafeQuarantineRecord(raw: string): boolean {
  return (
    parsePendingQuarantineMarker(raw) !== null ||
    parseLegacyQuarantineEnvelope(raw) !== null
  )
}

function isAllowedLockedLocalStorage(key: string, raw: string): boolean {
  if (key === AUTH_STORAGE_KEY) return isSafeAuthRecord(raw)
  if (key === STORAGE_KEY_V3) return isSafeEncryptedV3(raw)
  if (key === QUARANTINE_STORAGE_KEY) return isSafeQuarantineRecord(raw)
  return false
}

function collectLeftoverRecords(): Record<string, string> {
  const records: Record<string, string> = {}
  if (typeof localStorage !== 'undefined') {
    for (const key of listStorageKeys(localStorage)) {
      const raw = localStorage.getItem(key)
      if (raw === null) continue
      if (key === LEGACY_JWK_STORAGE_KEY) continue
      if (isAllowedLockedLocalStorage(key, raw)) continue
      if (key.startsWith('flatmatch_') || KNOWN_LEGACY_KEYS.includes(key)) {
        records[key] = raw
      }
    }
  }
  if (typeof sessionStorage !== 'undefined') {
    for (const key of listStorageKeys(sessionStorage)) {
      const raw = sessionStorage.getItem(key)
      if (raw === null) continue
      if (key.startsWith('flatmatch_')) {
        records[`session:${key}`] = raw
      }
    }
  }
  return records
}

function removeLegacyJwkFromDisk(): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(LEGACY_JWK_STORAGE_KEY)
}

function deleteCollectedRecords(records: Record<string, string>): void {
  for (const key of Object.keys(records)) {
    if (key.startsWith('session:')) {
      sessionStorage.removeItem(key.slice('session:'.length))
    } else {
      localStorage.removeItem(key)
    }
  }
}

function deleteAllReadableLeftovers(): void {
  const leftovers = collectLeftoverRecords()
  deleteCollectedRecords(leftovers)
  removeLegacyJwkFromDisk()
  if (typeof localStorage !== 'undefined') {
    for (const key of KNOWN_LEGACY_KEYS) {
      localStorage.removeItem(key)
    }
    const v3 = localStorage.getItem(STORAGE_KEY_V3)
    if (v3 !== null && !isSafeEncryptedV3(v3)) {
      localStorage.removeItem(STORAGE_KEY_V3)
    }
  }
}

function remainingReadableLeftovers(): boolean {
  return Object.keys(collectLeftoverRecords()).length > 0
}

function pendingRecordsPresent(): boolean {
  return pendingRecords !== null && Object.keys(pendingRecords).length > 0
}

function mergePendingRecords(records: Record<string, string>): void {
  if (Object.keys(records).length === 0) return
  pendingRecords = { ...(pendingRecords ?? {}), ...records }
}

function copyPendingRecords(): Record<string, string> | null {
  if (!pendingRecordsPresent() || !pendingRecords) return null
  return { ...pendingRecords }
}

export function wipePendingQuarantineRecords(): void {
  pendingRecords = null
}

export function pendingQuarantineRecordsPresent(): boolean {
  return pendingRecordsPresent()
}

async function decryptQuarantineBlob(
  key: CryptoKey,
  blob: QuarantineBlob,
): Promise<Record<string, string>> {
  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(base64ToBuffer(blob.iv)),
      additionalData: QUARANTINE_AAD,
    },
    key,
    base64ToBuffer(blob.ciphertext),
  )
  const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as unknown
  if (!isRecord(parsed) || !isRecord(parsed.records)) {
    throw new QuarantineError('Quarantined data could not be recovered.')
  }
  const records: Record<string, string> = {}
  for (const [recordKey, value] of Object.entries(parsed.records)) {
    if (typeof value === 'string') records[recordKey] = value
  }
  return records
}

function readQuarantineRaw(): string | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage.getItem(QUARANTINE_STORAGE_KEY)
}

function writePendingMarker(): void {
  const marker: PendingQuarantineMarker = {
    v: 2,
    kind: 'flatmatch-plaintext-quarantine',
    pending: true,
  }
  localStorage.setItem(QUARANTINE_STORAGE_KEY, JSON.stringify(marker))
  const roundTrip = localStorage.getItem(QUARANTINE_STORAGE_KEY)
  if (!roundTrip || parsePendingQuarantineMarker(roundTrip) === null) {
    throw new QuarantineError()
  }
}

function removeQuarantineRecord(): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(QUARANTINE_STORAGE_KEY)
}

export function hasQuarantinedVaultData(): boolean {
  if (pendingRecordsPresent()) return true
  return readQuarantineRaw() !== null
}

async function recoverLegacyEnvelopeIfPossible(): Promise<boolean> {
  const raw = readQuarantineRaw()
  if (raw === null) return true
  if (parsePendingQuarantineMarker(raw)) return pendingRecordsPresent()
  const envelope = parseLegacyQuarantineEnvelope(raw)
  if (!envelope) return false

  const key = peekPendingLegacyQuarantineKey()
  if (!key) return pendingRecordsPresent()

  const merged: Record<string, string> = {}
  for (const blob of envelope.blobs) {
    const records = await decryptQuarantineBlob(key, blob)
    Object.assign(merged, records)
  }
  mergePendingRecords(merged)
  wipePendingLegacyQuarantineKey()
  removeQuarantineRecord()
  return true
}

/**
 * Return leftovers held in memory after boot. Call only after a successful
 * passphrase unlock. Disk ciphertext is never unwrapped without that session.
 */
export async function readQuarantinedRecords(): Promise<Record<string, string> | null> {
  const pending = copyPendingRecords()
  if (pending) return pending

  if (!hasQuarantinedVaultData()) return null
  throw new QuarantineError(
    'Quarantined data cannot be recovered after this page was reloaded or the sealing key was removed. Reset app data to continue.',
  )
}

export async function clearPlaintextQuarantine(): Promise<void> {
  wipePendingQuarantineRecords()
  wipePendingLegacyQuarantineKey()
  bootPromise = null
  if (typeof localStorage !== 'undefined') {
    removeQuarantineRecord()
    for (const key of KNOWN_LEGACY_KEYS) {
      localStorage.removeItem(key)
    }
  }
  await clearQuarantineKey()
}

/**
 * Hold a leftover record in memory and remove the readable copy from disk.
 * Never writes a usable quarantine key.
 */
export async function sealStorageRecord(key: string): Promise<void> {
  if (typeof localStorage === 'undefined') return
  const raw = localStorage.getItem(key)
  if (raw === null) return
  try {
    mergePendingRecords({ [key]: raw })
    localStorage.removeItem(key)
    writePendingMarker()
  } catch {
    localStorage.removeItem(key)
    throw new QuarantineError()
  }
}

async function failClosedCleanup(
  keepResetMarker: boolean,
): Promise<BootQuarantineResult> {
  deleteAllReadableLeftovers()
  wipePendingQuarantineRecords()
  wipePendingLegacyQuarantineKey()
  try {
    await deleteQuarantineKeyFromDisk()
  } catch {
    // Disk key deletion is best-effort after a failed recovery.
  }
  try {
    if (keepResetMarker) {
      writePendingMarker()
    } else {
      const raw = readQuarantineRaw()
      if (raw !== null && parsePendingQuarantineMarker(raw) === null) {
        removeQuarantineRecord()
      }
    }
  } catch {
    if (keepResetMarker) {
      try {
        writePendingMarker()
      } catch {
        // Best-effort marker so a reload still fails closed.
      }
    }
  }
  return { failedClosed: true, deletedReadableData: true }
}

async function runQuarantineBoot(): Promise<BootQuarantineResult> {
  removeLegacyJwkFromDisk()

  const startedWithQuarantine = readQuarantineRaw() !== null
  let capturedLegacyKey = false

  try {
    await captureAndRemoveLegacyQuarantineKey()
    capturedLegacyKey = peekPendingLegacyQuarantineKey() !== null
    await deleteQuarantineKeyFromDisk()
  } catch {
    return failClosedCleanup(
      startedWithQuarantine || remainingReadableLeftovers() || capturedLegacyKey,
    )
  }

  const leftovers = collectLeftoverRecords()
  const hadLeftovers = Object.keys(leftovers).length > 0
  const keepResetMarker =
    startedWithQuarantine || hadLeftovers || capturedLegacyKey || pendingRecordsPresent()

  if (hadLeftovers) {
    mergePendingRecords(leftovers)
    deleteCollectedRecords(leftovers)
    removeLegacyJwkFromDisk()
  }

  try {
    const recovered = await recoverLegacyEnvelopeIfPossible()
    if (!recovered) {
      return failClosedCleanup(true)
    }

    if (pendingRecordsPresent()) {
      writePendingMarker()
    }

    const raw = readQuarantineRaw()
    if (raw !== null && !pendingRecordsPresent()) {
      return failClosedCleanup(true)
    }
    if (raw !== null && parsePendingQuarantineMarker(raw) === null) {
      return failClosedCleanup(true)
    }

    if (remainingReadableLeftovers()) {
      throw new QuarantineError()
    }

    wipePendingLegacyQuarantineKey()
    await deleteQuarantineKeyFromDisk()
    return { failedClosed: false, deletedReadableData: false }
  } catch {
    return failClosedCleanup(keepResetMarker)
  }
}

/**
 * Run at startup while locked. Removes readable leftovers from disk without
 * needing the passphrase. Holds recovered records in memory only.
 */
export async function quarantineLeftoversAtBoot(): Promise<BootQuarantineResult> {
  if (!bootPromise) {
    bootPromise = runQuarantineBoot()
  }
  return bootPromise
}

export function lockedStorageHasReadableLeftovers(): boolean {
  removeLegacyJwkFromDisk()
  return remainingReadableLeftovers()
}
