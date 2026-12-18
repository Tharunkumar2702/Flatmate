import http from 'node:http'

const HOST = '127.0.0.1'
const PORT = 8787
const MAX_BODY_BYTES = 2_000_000
const USER_ID = /^u_[a-z0-9-]{8,40}$/
const MAX_NAME = 40
const MAX_CITY = 80
const MAX_BIO = 500
const MAX_BUDGET = 10_000_000
const MAX_PHOTO = 280_000
const MAX_FLAT_PHOTOS = 3
const MAX_MESSAGE = 2000
const MAX_MESSAGES_PER_PAIR = 400
const MAX_MESSAGES_PER_MINUTE = 40
const MESSAGE_ID = /^[A-Za-z0-9-]{8,80}$/

const AVATAR_IDS = new Set([
  'female-1',
  'female-2',
  'female-3',
  'female-4',
  'female-5',
  'female-6',
  'male-1',
  'male-2',
  'male-3',
  'male-4',
  'male-5',
  'male-6',
])
const LEGACY_AVATAR_MAP = {
  sage: 'female-1',
  coral: 'female-2',
  teal: 'female-3',
  sand: 'female-4',
  indigo: 'male-1',
  rose: 'male-2',
  moss: 'male-3',
  slate: 'male-4',
}
const SCENE_IDS = new Set([
  'scene:living',
  'scene:kitchen',
  'scene:bedroom',
  'scene:balcony',
])
const HOBBIES = new Set([
  'Cooking',
  'Gaming',
  'Reading',
  'Fitness',
  'Music',
  'Movies',
  'Hiking',
  'Photography',
  'Art',
  'Yoga',
  'Travel',
  'Board games',
  'Pets',
  'Gardening',
  'Tech',
  'Sports',
])
const SLEEP = new Set(['early_bird', 'night_owl', 'flexible'])
const SMOKING = new Set(['yes', 'no', 'occasionally', 'outdoors_only'])
const DRINKING = new Set(['never', 'socially', 'regularly'])
const FOOD = new Set(['veg', 'non_veg', 'eggetarian', 'vegan', 'no_preference'])
const CLEANLINESS = new Set(['relaxed', 'moderate', 'neat_freak'])
const GUESTS = new Set(['rarely', 'sometimes', 'often', 'parties_ok'])
const LOOKING_FOR = new Set(['room_in_flat', 'seeking_flatmate'])
const PHOTO_DATA_URL =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/
const DEFAULT_GRADIENT =
  'linear-gradient(145deg, #7eb8a2 0%, #3d7a6a 50%, #e07a5f 100%)'
const HEX_COLOR = '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})'
const RGB_COLOR =
  'rgba?\\(\\s*(?:\\d{1,3})\\s*,\\s*(?:\\d{1,3})\\s*,\\s*(?:\\d{1,3})(?:\\s*,\\s*(?:0|1|0?\\.\\d+))?\\s*\\)'
const COLOR = `(?:${HEX_COLOR}|${RGB_COLOR})`
const STOP = `${COLOR}(?:\\s+\\d{1,3}(?:\\.\\d+)?%)?`
const SAFE_GRADIENT = new RegExp(
  `^linear-gradient\\(\\s*\\d{1,3}(?:\\.\\d+)?deg\\s*,\\s*${STOP}(?:\\s*,\\s*${STOP})+\\s*\\)$`,
)

/** @type {Map<string, Record<string, unknown>>} */
const profiles = new Map()
/** @type {Map<string, Set<string>>} */
const likes = new Map()
/** @type {Map<string, Set<string>>} */
const passes = new Map()
/** @type {Map<string, Set<import('node:http').ServerResponse>>} */
const subscribers = new Map()
/** @type {Map<string, Array<{ id: string, from: string, to: string, body: string, createdAt: number }>>} */
const messages = new Map()
/** @type {Map<string, number[]>} */
const sendTimes = new Map()

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isUserId(value) {
  return typeof value === 'string' && USER_ID.test(value)
}

function ensureSet(map, key) {
  let set = map.get(key)
  if (!set) {
    set = new Set()
    map.set(key, set)
  }
  return set
}

function liked(from, to) {
  return likes.get(from)?.has(to) === true
}

function passed(from, to) {
  return passes.get(from)?.has(to) === true
}

function matched(a, b) {
  return liked(a, b) && liked(b, a)
}

function pairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function allowSend(userId) {
  const now = Date.now()
  const recent = (sendTimes.get(userId) ?? []).filter((at) => now - at < 60_000)
  if (recent.length >= MAX_MESSAGES_PER_MINUTE) {
    sendTimes.set(userId, recent)
    return false
  }
  recent.push(now)
  sendTimes.set(userId, recent)
  return true
}

function parseChatBody(value) {
  if (typeof value !== 'string') return null
  const body = value.trim()
  if (!body || body.length > MAX_MESSAGE) return null
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(body)) return null
  return body
}

function publicProfile(userId) {
  const stored = profiles.get(userId)
  return stored ? { ...stored } : null
}

function sanitizeGradient(value) {
  if (typeof value !== 'string') return DEFAULT_GRADIENT
  const trimmed = value.trim()
  if (!SAFE_GRADIENT.test(trimmed)) return DEFAULT_GRADIENT
  return trimmed
}

function sanitizeAvatarId(value) {
  if (typeof value !== 'string') return null
  if (AVATAR_IDS.has(value)) return value
  if (!Object.hasOwn(LEGACY_AVATAR_MAP, value)) return null
  const mapped = LEGACY_AVATAR_MAP[value]
  return typeof mapped === 'string' && AVATAR_IDS.has(mapped) ? mapped : null
}

function sanitizeInitials(value, fallbackName) {
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()
    if (cleaned.length >= 1) return cleaned
  }
  const parts = String(fallbackName)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'FM'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function sanitizePhotoDataUrl(value) {
  if (typeof value !== 'string') return null
  if (value.length > MAX_PHOTO) return null
  if (!PHOTO_DATA_URL.test(value)) return null
  return value
}

function sanitizeFlatPhoto(value) {
  if (typeof value !== 'string') return null
  if (SCENE_IDS.has(value)) return value
  return sanitizePhotoDataUrl(value)
}

function parseHobbies(value) {
  if (!Array.isArray(value)) return null
  const hobbies = []
  const seen = new Set()
  for (const item of value) {
    if (typeof item !== 'string' || !HOBBIES.has(item) || seen.has(item)) continue
    seen.add(item)
    hobbies.push(item)
  }
  if (hobbies.length < 2 || hobbies.length > 8) return null
  return hobbies
}

function parseProfile(userId, value) {
  if (!isRecord(value)) return null
  const name = typeof value.name === 'string' ? value.name.trim() : ''
  const city = typeof value.city === 'string' ? value.city.trim() : ''
  const bio = typeof value.bio === 'string' ? value.bio.trim() : ''
  const age = value.age
  const hobbies = parseHobbies(value.hobbies)

  if (name.length < 2 || name.length > MAX_NAME) return null
  if (city.length < 2 || city.length > MAX_CITY) return null
  if (bio.length < 20 || bio.length > MAX_BIO) return null
  if (typeof age !== 'number' || !Number.isInteger(age) || age < 18 || age > 80) {
    return null
  }
  if (!hobbies) return null
  if (typeof value.sleepTiming !== 'string' || !SLEEP.has(value.sleepTiming)) {
    return null
  }
  if (typeof value.smoking !== 'string' || !SMOKING.has(value.smoking)) return null
  if (typeof value.drinking !== 'string' || !DRINKING.has(value.drinking)) {
    return null
  }
  if (
    typeof value.foodPreference !== 'string' ||
    !FOOD.has(value.foodPreference)
  ) {
    return null
  }
  if (
    typeof value.cleanliness !== 'string' ||
    !CLEANLINESS.has(value.cleanliness)
  ) {
    return null
  }
  if (
    typeof value.guestsComfort !== 'string' ||
    !GUESTS.has(value.guestsComfort)
  ) {
    return null
  }
  if (typeof value.lookingFor !== 'string' || !LOOKING_FOR.has(value.lookingFor)) {
    return null
  }
  if (
    typeof value.budgetMin !== 'number' ||
    typeof value.budgetMax !== 'number' ||
    !Number.isFinite(value.budgetMin) ||
    !Number.isFinite(value.budgetMax)
  ) {
    return null
  }
  if (value.budgetMin <= 0 || value.budgetMax < value.budgetMin) return null
  if (value.budgetMin > MAX_BUDGET || value.budgetMax > MAX_BUDGET) return null

  const lookingFor = value.lookingFor
  const flatPhotos = []
  if (lookingFor === 'seeking_flatmate' && Array.isArray(value.flatPhotos)) {
    for (const item of value.flatPhotos) {
      const photo = sanitizeFlatPhoto(item)
      if (!photo || flatPhotos.includes(photo)) continue
      flatPhotos.push(photo)
      if (flatPhotos.length >= MAX_FLAT_PHOTOS) break
    }
  }

  return {
    id: userId,
    name,
    age,
    bio,
    city,
    photoGradient: sanitizeGradient(value.photoGradient),
    photoInitials: sanitizeInitials(value.photoInitials, name),
    avatarId: sanitizeAvatarId(value.avatarId),
    photoDataUrl: sanitizePhotoDataUrl(value.photoDataUrl),
    flatPhotos,
    hobbies,
    sleepTiming: value.sleepTiming,
    smoking: value.smoking,
    drinking: value.drinking,
    foodPreference: value.foodPreference,
    cleanliness: value.cleanliness,
    guestsComfort: value.guestsComfort,
    lookingFor,
    budgetMin: value.budgetMin,
    budgetMax: value.budgetMax,
  }
}

function corsHeaders(req) {
  const origin = req.headers.origin
  const headers = {
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  }
  if (
    typeof origin === 'string' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  ) {
    headers['Access-Control-Allow-Origin'] = origin
  }
  return headers
}

function sendJson(req, res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    ...corsHeaders(req),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  })
  res.end(payload)
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('too_large'), { code: 'too_large' }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) {
        reject(Object.assign(new Error('invalid_json'), { code: 'invalid_json' }))
        return
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(Object.assign(new Error('invalid_json'), { code: 'invalid_json' }))
      }
    })
    req.on('error', reject)
  })
}

function notify(userId, event, data) {
  const listeners = subscribers.get(userId)
  if (!listeners || listeners.size === 0) return
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const res of listeners) {
    try {
      res.write(payload)
    } catch {
      listeners.delete(res)
    }
  }
}

function deckFor(userId) {
  const result = []
  const viewer = profiles.get(userId)
  if (!viewer?.lookingFor) return result
  for (const [otherId, profile] of profiles) {
    if (otherId === userId) continue
    if (liked(userId, otherId) || passed(userId, otherId)) continue
    if (passed(otherId, userId)) continue
    if (!profile.lookingFor || profile.lookingFor === viewer.lookingFor) continue
    result.push({ ...profile })
  }
  return result
}

function pendingLikes(userId) {
  const incoming = []
  for (const [fromId, likedSet] of likes) {
    if (fromId === userId) continue
    if (!likedSet.has(userId)) continue
    if (liked(userId, fromId)) continue
    if (passed(userId, fromId)) continue
    const profile = publicProfile(fromId)
    if (!profile) continue
    incoming.push({ from: fromId, profile })
  }
  return incoming
}

function queryUserId(url) {
  const userId = url.searchParams.get('userId')
  if (!isUserId(userId)) return { error: 400 }
  if (!profiles.has(userId)) return { error: 404 }
  return { userId }
}

async function handleRegister(req, res) {
  let body
  try {
    body = await readJson(req)
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? err.code : ''
    sendJson(req, res, code === 'too_large' ? 413 : 400, { error: 'invalid_json' })
    return
  }
  if (!isRecord(body) || !isUserId(body.userId)) {
    sendJson(req, res, 400, { error: 'invalid_user' })
    return
  }
  const profile = parseProfile(body.userId, body.profile)
  if (!profile) {
    sendJson(req, res, 400, { error: 'invalid_profile' })
    return
  }
  profiles.set(body.userId, profile)
  ensureSet(likes, body.userId)
  ensureSet(passes, body.userId)
  sendJson(req, res, 200, { ok: true, userId: body.userId })
}

async function handleLikeOrPass(req, res, kind) {
  let body
  try {
    body = await readJson(req)
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? err.code : ''
    sendJson(req, res, code === 'too_large' ? 413 : 400, { error: 'invalid_json' })
    return
  }
  if (!isRecord(body) || !isUserId(body.from) || !isUserId(body.to)) {
    sendJson(req, res, 400, { error: 'invalid_ids' })
    return
  }
  if (body.from === body.to) {
    sendJson(req, res, 400, { error: 'invalid_ids' })
    return
  }
  if (!profiles.has(body.from) || !profiles.has(body.to)) {
    sendJson(req, res, 404, { error: 'unknown_id' })
    return
  }

  if (kind === 'pass') {
    ensureSet(passes, body.from).add(body.to)
    likes.get(body.from)?.delete(body.to)
    sendJson(req, res, 200, { ok: true })
    return
  }

  const alreadyLiked = liked(body.from, body.to)
  ensureSet(likes, body.from).add(body.to)
  passes.get(body.from)?.delete(body.to)

  const mutual = liked(body.to, body.from)
  if (mutual) {
    if (!alreadyLiked) {
      const fromProfile = publicProfile(body.from)
      const toProfile = publicProfile(body.to)
      if (fromProfile) {
        notify(body.to, 'match', { withId: body.from, profile: fromProfile })
      }
      if (toProfile) {
        notify(body.from, 'match', { withId: body.to, profile: toProfile })
      }
    }
    sendJson(req, res, 200, { matched: true })
    return
  }

  if (!alreadyLiked) {
    const fromProfile = publicProfile(body.from)
    if (fromProfile) {
      notify(body.to, 'incoming_like', { from: body.from, profile: fromProfile })
    }
  }
  sendJson(req, res, 200, { matched: false })
}

async function handleMessagePost(req, res) {
  let body
  try {
    body = await readJson(req)
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? err.code : ''
    sendJson(req, res, code === 'too_large' ? 413 : 400, { error: 'invalid_json' })
    return
  }
  if (!isRecord(body) || !isUserId(body.from) || !isUserId(body.to)) {
    sendJson(req, res, 400, { error: 'invalid_ids' })
    return
  }
  if (body.from === body.to) {
    sendJson(req, res, 400, { error: 'invalid_ids' })
    return
  }
  if (!profiles.has(body.from) || !profiles.has(body.to)) {
    sendJson(req, res, 404, { error: 'unknown_id' })
    return
  }
  if (!matched(body.from, body.to)) {
    sendJson(req, res, 403, { error: 'not_matched' })
    return
  }
  if (typeof body.id !== 'string' || !MESSAGE_ID.test(body.id)) {
    sendJson(req, res, 400, { error: 'invalid_message' })
    return
  }
  const text = parseChatBody(body.body)
  if (!text) {
    sendJson(req, res, 400, { error: 'invalid_message' })
    return
  }

  const key = pairKey(body.from, body.to)
  const thread = messages.get(key) ?? []
  const existing = thread.find((item) => item.id === body.id)
  if (existing) {
    if (
      existing.from === body.from &&
      existing.to === body.to &&
      existing.body === text
    ) {
      sendJson(req, res, 200, { ok: true, message: existing })
      return
    }
    sendJson(req, res, 409, { error: 'duplicate_id' })
    return
  }
  if (!allowSend(body.from)) {
    sendJson(req, res, 429, { error: 'rate_limited' })
    return
  }
  if (thread.length >= MAX_MESSAGES_PER_PAIR) {
    sendJson(req, res, 409, { error: 'thread_full' })
    return
  }

  const message = {
    id: body.id,
    from: body.from,
    to: body.to,
    body: text,
    createdAt: Date.now(),
  }
  thread.push(message)
  messages.set(key, thread)
  notify(body.to, 'chat_message', message)
  sendJson(req, res, 200, { ok: true, message })
}

function handleMessageList(req, res, url) {
  const parsed = queryUserId(url)
  if (parsed.error) {
    sendJson(req, res, parsed.error, {
      error: parsed.error === 404 ? 'unknown_id' : 'invalid_user',
    })
    return
  }
  const withId = url.searchParams.get('withId')
  if (!isUserId(withId) || withId === parsed.userId) {
    sendJson(req, res, 400, { error: 'invalid_ids' })
    return
  }
  if (!profiles.has(withId)) {
    sendJson(req, res, 404, { error: 'unknown_id' })
    return
  }
  if (!matched(parsed.userId, withId)) {
    sendJson(req, res, 403, { error: 'not_matched' })
    return
  }
  sendJson(req, res, 200, {
    messages: messages.get(pairKey(parsed.userId, withId)) ?? [],
  })
}

function handleEvents(req, res, url) {
  const parsed = queryUserId(url)
  if (parsed.error) {
    sendJson(req, res, parsed.error, {
      error: parsed.error === 404 ? 'unknown_id' : 'invalid_user',
    })
    return
  }
  const userId = parsed.userId
  res.writeHead(200, {
    ...corsHeaders(req),
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
  })
  res.write(': connected\n\n')
  const listeners = ensureSet(subscribers, userId)
  listeners.add(res)
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n')
    } catch {
      clearInterval(heartbeat)
    }
  }, 15000)
  req.on('close', () => {
    clearInterval(heartbeat)
    listeners.delete(res)
  })
}

const server = http.createServer(async (req, res) => {
  const host = req.headers.host ?? ''
  if (host !== `${HOST}:${PORT}` && host !== HOST) {
    sendJson(req, res, 400, { error: 'invalid_host' })
    return
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders(req))
    res.end()
    return
  }

  let url
  try {
    url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`)
  } catch {
    sendJson(req, res, 400, { error: 'invalid_url' })
    return
  }

  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(req, res, 200, { ok: true })
      return
    }
    if (req.method === 'POST' && url.pathname === '/register') {
      await handleRegister(req, res)
      return
    }
    if (req.method === 'GET' && url.pathname === '/deck') {
      const parsed = queryUserId(url)
      if (parsed.error) {
        sendJson(req, res, parsed.error, {
          error: parsed.error === 404 ? 'unknown_id' : 'invalid_user',
        })
        return
      }
      sendJson(req, res, 200, { profiles: deckFor(parsed.userId) })
      return
    }
    if (req.method === 'POST' && url.pathname === '/like') {
      await handleLikeOrPass(req, res, 'like')
      return
    }
    if (req.method === 'POST' && url.pathname === '/pass') {
      await handleLikeOrPass(req, res, 'pass')
      return
    }
    if (req.method === 'GET' && url.pathname === '/events') {
      handleEvents(req, res, url)
      return
    }
    if (req.method === 'POST' && url.pathname === '/messages') {
      await handleMessagePost(req, res)
      return
    }
    if (req.method === 'GET' && url.pathname === '/messages') {
      handleMessageList(req, res, url)
      return
    }
    if (req.method === 'GET' && url.pathname === '/likes') {
      const parsed = queryUserId(url)
      if (parsed.error) {
        sendJson(req, res, parsed.error, {
          error: parsed.error === 404 ? 'unknown_id' : 'invalid_user',
        })
        return
      }
      sendJson(req, res, 200, { likes: pendingLikes(parsed.userId) })
      return
    }
    sendJson(req, res, 404, { error: 'not_found' })
  } catch {
    if (!res.headersSent) {
      sendJson(req, res, 500, { error: 'server_error' })
    }
  }
})

server.listen(PORT, HOST, () => {
  console.log(`FlatMatch relay listening on http://${HOST}:${PORT}`)
})
