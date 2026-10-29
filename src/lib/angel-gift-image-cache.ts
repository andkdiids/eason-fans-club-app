import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import { Skia, type SkImage } from '@shopify/react-native-skia'
import { AsyncResourceCache } from './async-resource-cache'

const DISK_CACHE_DIRECTORY = 'ecfc-angel-gift-badges'
const MAX_DISK_FILES = 48
const MAX_DISK_BYTES = 96 * 1024 * 1024
const MAX_PARALLEL_DOWNLOADS = 3

type ResolvedBadgeImage = Readonly<{ uri: string; bytes: number; diskHit: boolean; elapsedMs: number }>
type CacheMetrics = { diskHits: number; downloads: number; duplicateRequests: number; decodeCount: number; decodeHits: number; failures: number }

const metrics: CacheMetrics = { diskHits: 0, downloads: 0, duplicateRequests: 0, decodeCount: 0, decodeHits: 0, failures: 0 }
const uriHashes = new Map<string, Promise<string>>()
const pendingFiles = new Map<string, Promise<ResolvedBadgeImage>>()
const fileUseOrder = new Map<string, number>()
const decodedImages = new AsyncResourceCache<SkImage>(8, 500)
const downloadQueue: { priority: number; sequence: number; run: () => void }[] = []
let activeDownloads = 0
let queueSequence = 0
let directoryPromise: Promise<Directory> | null = null

function cacheDirectory() {
  if (!directoryPromise) {
    const directory = new Directory(Paths.cache, DISK_CACHE_DIRECTORY)
    directoryPromise = Promise.resolve().then(() => {
      if (!directory.exists) directory.create({ intermediates: true, idempotent: true })
      return directory
    })
  }
  return directoryPromise
}

function withDownloadSlot<T>(priority: 'result' | 'visible', run: () => Promise<T>): Promise<T> {
  const priorityValue = priority === 'result' ? 0 : 1
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeDownloads += 1
      void run().then(resolve, reject).finally(() => {
        activeDownloads = Math.max(0, activeDownloads - 1)
        downloadQueue.sort((left, right) => left.priority - right.priority || left.sequence - right.sequence)
        downloadQueue.shift()?.run()
      })
    }
    if (activeDownloads < MAX_PARALLEL_DOWNLOADS) start()
    else downloadQueue.push({ priority: priorityValue, sequence: queueSequence++, run: start })
  })
}

async function uriHash(uri: string) {
  let pending = uriHashes.get(uri)
  if (!pending) {
    pending = digestStringAsync(CryptoDigestAlgorithm.SHA256, uri)
    uriHashes.set(uri, pending)
  }
  return pending
}

async function pruneDiskCache(directory: Directory, keepUri: string) {
  try {
    const files = directory.list().filter((entry): entry is File => entry instanceof File)
    const entries = files.map((file) => {
      const info = file.info()
      return { file, size: info.size ?? 0, used: fileUseOrder.get(file.uri) ?? info.modificationTime ?? 0 }
    }).filter((entry) => entry.size > 0)
    let totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0)
    let totalFiles = entries.length
    for (const entry of entries.sort((left, right) => left.used - right.used)) {
      if (totalFiles <= MAX_DISK_FILES && totalBytes <= MAX_DISK_BYTES) break
      if (entry.file.uri === keepUri) continue
      entry.file.delete()
      fileUseOrder.delete(entry.file.uri)
      totalFiles -= 1
      totalBytes -= entry.size
    }
  } catch {
    // Disk cache pruning is best-effort; a cache failure must not block artwork rendering.
  }
}

export async function resolveBadgeImageUri(uri: string, priority: 'result' | 'visible' = 'visible', forceRefresh = false): Promise<ResolvedBadgeImage> {
  const startedAt = performance.now()
  if (!/^https:\/\//i.test(uri)) return { uri, bytes: 0, diskHit: true, elapsedMs: 0 }
  if (forceRefresh) pendingFiles.delete(uri)
  const existing = pendingFiles.get(uri)
  if (existing) {
    metrics.duplicateRequests += 1
    return existing
  }

  let pending: Promise<ResolvedBadgeImage>
  pending = withDownloadSlot(priority, async () => {
    const directory = await cacheDirectory()
    const hash = await uriHash(uri)
    const file = new File(directory, `${hash}.png`)
    if (!forceRefresh && file.exists) {
      const info = file.info()
      if ((info.size ?? 0) > 0) {
        metrics.diskHits += 1
        fileUseOrder.set(file.uri, ++queueSequence)
        return { uri: file.uri, bytes: info.size ?? 0, diskHit: true, elapsedMs: Math.round(performance.now() - startedAt) }
      }
      try { file.delete() } catch { /* Retry a corrupt or partial cache file below. */ }
    }

    metrics.downloads += 1
    try {
      const downloaded = await File.downloadFileAsync(uri, file, { idempotent: true })
      const info = downloaded.info()
      if (!downloaded.exists || (info.size ?? 0) <= 0) throw new Error('Downloaded badge image is empty.')
      fileUseOrder.set(downloaded.uri, ++queueSequence)
      await pruneDiskCache(directory, downloaded.uri)
      return { uri: downloaded.uri, bytes: info.size ?? 0, diskHit: false, elapsedMs: Math.round(performance.now() - startedAt) }
    } catch (error) {
      try { if (file.exists) file.delete() } catch { /* Leave the filesystem in control if it refuses cleanup. */ }
      throw error
    }
  }).catch((error: unknown) => {
    metrics.failures += 1
    throw error
  }).finally(() => { if (pendingFiles.get(uri) === pending) pendingFiles.delete(uri) })
  pendingFiles.set(uri, pending)
  return pending
}

async function decodeBadgeImage(uri: string, priority: 'result' | 'visible', forceRefresh: boolean) {
  const startedAt = performance.now()
  let resolved = await resolveBadgeImageUri(uri, priority, forceRefresh)
  let image: SkImage | null = null
  try {
    image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(resolved.uri))
  } catch (error) {
    if (resolved.diskHit && /^https:\/\//i.test(uri)) {
      try {
        resolved = await resolveBadgeImageUri(uri, priority, true)
        image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(resolved.uri))
      } catch {
        metrics.failures += 1
        throw new Error('Badge image could not be decoded.')
      }
    } else {
      metrics.failures += 1
      throw new Error('Badge image could not be decoded.', { cause: error })
    }
  }
  if (!image && resolved.diskHit && /^https:\/\//i.test(uri)) {
    try {
      resolved = await resolveBadgeImageUri(uri, priority, true)
      image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(resolved.uri))
    } catch {
      metrics.failures += 1
      throw new Error('Badge image could not be decoded.')
    }
  }
  if (!image) {
    metrics.failures += 1
    throw new Error('Badge image could not be decoded.')
  }
  metrics.decodeCount += 1
  if (__DEV__) console.debug('[AngelGiftBadgeImage]', JSON.stringify({ source: resolved.diskHit ? 'disk-cache' : 'network', bytes: resolved.bytes, width: image.width(), height: image.height(), elapsedMs: Math.round(performance.now() - startedAt) }))
  return image
}

export function acquireBadgeSkiaImage(uri: string, priority: 'result' | 'visible' = 'visible', forceRefresh = false) {
  const wasCached = decodedImages.has(uri)
  if (wasCached) metrics.decodeHits += 1
  return decodedImages.acquire(uri, () => decodeBadgeImage(uri, priority, forceRefresh))
}

export function getAngelGiftImageCacheMetrics(): Readonly<CacheMetrics> {
  return { ...metrics }
}

export function resetAngelGiftImageCacheForTests() {
  decodedImages.clear()
  uriHashes.clear()
  pendingFiles.clear()
  fileUseOrder.clear()
  for (const key of Object.keys(metrics) as (keyof CacheMetrics)[]) metrics[key] = 0
}
