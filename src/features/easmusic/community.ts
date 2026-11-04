export type MyLivePhotoCategory = 'TICKET' | 'LIVE'

export const MY_LIVE_PHOTO_LIMITS: Record<MyLivePhotoCategory, number> = { TICKET: 2, LIVE: 6 }

const LIVE_PHOTO_MIME_BY_EXTENSION: Record<string, string> = {
  avif: 'image/avif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

const LIVE_PHOTO_EXTENSIONS_BY_MIME: Record<string, string> = {
  'image/avif': 'avif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function getLivePhotoUploadType(mimeType?: string | null, fileName?: string | null, uri?: string | null) {
  const mime = mimeType?.trim().toLowerCase()
  if (mime) {
    const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime
    const extension = LIVE_PHOTO_EXTENSIONS_BY_MIME[normalizedMime]
    return extension ? { mimeType: normalizedMime, extension } : null
  }

  for (const source of [fileName, uri]) {
    if (!source) continue
    const pathWithoutQuery = source.split(/[?#]/, 1)[0]
    const extension = pathWithoutQuery.split('.').pop()?.trim().toLowerCase()
    const normalizedMime = extension ? LIVE_PHOTO_MIME_BY_EXTENSION[extension] : undefined
    if (normalizedMime && extension) return {
      mimeType: normalizedMime,
      extension: LIVE_PHOTO_EXTENSIONS_BY_MIME[normalizedMime],
    }
  }
  return null
}

export function getMyLivePhotoCapacity(category: MyLivePhotoCategory, ticketCount: number, liveCount: number) {
  const categoryCount = category === 'TICKET' ? ticketCount : liveCount
  const categoryRemaining = Math.max(0, MY_LIVE_PHOTO_LIMITS[category] - categoryCount)
  const totalRemaining = Math.max(0, 8 - ticketCount - liveCount)
  return Math.min(categoryRemaining, totalRemaining)
}
