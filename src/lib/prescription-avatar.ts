import { Skia } from '@shopify/react-native-skia'
import type { SkData, SkImage } from '@shopify/react-native-skia'
import { AsyncResourceCache, type AsyncResourceLease } from '@/src/lib/async-resource-cache'
import { resolveMediaUrl } from '@/src/lib/media-url'

export type PrescriptionAvatar = Readonly<{
  image: SkImage
  data: SkData
  dispose: () => void
}>

export type PrescriptionAvatarLease = AsyncResourceLease<PrescriptionAvatar>

// Pictures retain their avatar lease until they themselves are disposed. A small
// shared cache deduplicates downloads and decodes across the prescription shelf.
const avatarCache = new AsyncResourceCache<PrescriptionAvatar>(4, 500)
const MAX_AVATAR_BYTES = 5 * 1024 * 1024

async function loadAvatar(url: string): Promise<PrescriptionAvatar> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetch(url, { credentials: 'omit', signal: controller.signal })
    if (!response.ok) throw new Error('Avatar request failed.')
    const contentLength = Number(response.headers.get('content-length'))
    if (contentLength > MAX_AVATAR_BYTES) throw new Error('Avatar is too large.')
    const buffer = await response.arrayBuffer()
    if (!buffer.byteLength || buffer.byteLength > MAX_AVATAR_BYTES) throw new Error('Avatar is invalid.')
    const data = Skia.Data.fromBytes(new Uint8Array(buffer))
    let image: SkImage | null
    try { image = Skia.Image.MakeImageFromEncoded(data) } catch (error) { data.dispose(); throw error }
    if (!image) {
      data.dispose()
      throw new Error('Avatar could not be decoded.')
    }
    if (image.width() > 4096 || image.height() > 4096 || image.width() < 1 || image.height() < 1) {
      image.dispose()
      data.dispose()
      throw new Error('Avatar dimensions are invalid.')
    }
    return { image, data, dispose: () => { image.dispose(); data.dispose() } }
  } finally {
    clearTimeout(timer)
  }
}

/** Missing or failed avatars leave the existing artwork usable and retryable. */
export async function acquirePrescriptionAvatar(value?: string | null): Promise<PrescriptionAvatarLease | null> {
  const url = resolveMediaUrl(value)
  if (!url) return null
  try {
    return await avatarCache.acquire(url, () => loadAvatar(url))
  } catch {
    return null
  }
}
