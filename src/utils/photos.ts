import { MAX_PHOTO_DATA_URL_LENGTH, sanitizePhotoDataUrl } from './validate'

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_EDGE = 720

export async function readProfilePhoto(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Use a JPEG, PNG, or WebP photo.')
  }
  if (file.size > 4_000_000) {
    throw new Error('Choose a photo smaller than 4 MB.')
  }

  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Could not read that photo.')
  }
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
  const clean = sanitizePhotoDataUrl(dataUrl)
  if (!clean || clean.length > MAX_PHOTO_DATA_URL_LENGTH) {
    throw new Error('That photo is too large after compression. Try another.')
  }
  return clean
}
