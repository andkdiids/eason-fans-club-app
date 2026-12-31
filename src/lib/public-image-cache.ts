import { Directory, File, Paths } from 'expo-file-system'
import { fetch } from 'expo/fetch'
import { publicImageCacheName, canStorePublicImage, isManagedCacheFile, IMAGE_CACHE_AGE_MS, type PublicImageCacheClass } from './public-image-cache-policy'
import { validHeroImageHeader } from './home-hero-cache-policy'
const folders = { avatar: new Directory(Paths.cache, 'ecfc-avatar-public-v1'), browse: new Directory(Paths.cache, 'ecfc-browse-public-v1') }
const maxBytes = { avatar: 32 * 1024 * 1024, browse: 128 * 1024 * 1024 }
const perFile = { avatar: 2 * 1024 * 1024, browse: 5 * 1024 * 1024 }
const pending = new Map<string, Promise<string | null>>()
const retainCount = new Map<string, number>()
let browseEpoch = 0
let serial: Promise<unknown> = Promise.resolve()
function getFile(kind: PublicImageCacheClass, uri: string) { const name = publicImageCacheName(uri, kind); return name ? new File(folders[kind], name) : null }
export function peekPublicImage(kind: PublicImageCacheClass, uri: string) {
  try { const file = getFile(kind, uri); if (!file?.exists) return null; const info = file.info(); return info.size && info.size <= perFile[kind] && Date.now() - (info.modificationTime || 0) <= IMAGE_CACHE_AGE_MS ? file.uri : null } catch { return null }
}
export function retainPublicImage(kind: PublicImageCacheClass, uri: string) {
  const name = getFile(kind, uri)?.uri
  if (!name) return () => undefined
  retainCount.set(name, (retainCount.get(name) || 0) + 1)
  return () => { const count = (retainCount.get(name) || 1) - 1; if (count > 0) retainCount.set(name, count); else retainCount.delete(name) }
}
function managed(kind: PublicImageCacheClass) {
  const folder = folders[kind]
  return folder.exists ? folder.list().filter((item): item is File => item instanceof File && isManagedCacheFile(item.name)) : []
}
function reserve(kind: PublicImageCacheClass, keep: string) {
  const files = managed(kind).map(file => ({ file, info: file.info() })).sort((a,b) => (a.info.modificationTime || 0) - (b.info.modificationTime || 0))
  let total = files.reduce((n, row) => n + (row.info.size || 0), 0), count = files.length
  for (const row of files) {
    if (row.file.uri === keep || retainCount.has(row.file.uri)) continue
    if (total + perFile[kind] <= maxBytes[kind] && count < 256 && Date.now() - (row.info.modificationTime || 0) <= IMAGE_CACHE_AGE_MS) continue
    row.file.delete(); total -= row.info.size || 0; count--
  }
  return total + perFile[kind] <= maxBytes[kind] && count < 256
}
async function store(kind: PublicImageCacheClass, uri: string, epoch: number) {
  const file = getFile(kind, uri)
  if (!file || kind === 'browse' && epoch !== browseEpoch) return null
  const hit = peekPublicImage(kind, uri); if (hit) return hit
  const temp = new File(folders[kind], file.name + '.partial'); const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 5_000)
  try {
    if (!folders[kind].exists) folders[kind].create({ intermediates: true, idempotent: true })
    if (file.exists) file.delete(); if (temp.exists) temp.delete()
    if (!reserve(kind, file.uri)) return null
    const result = await fetch(uri, { credentials: 'omit', redirect: 'error', signal: controller.signal })
    const declared = Number(result.headers.get('content-length') || 0)
    if (!result.ok || result.url !== uri || !result.body || declared > perFile[kind] || !canStorePublicImage(result.headers.get('cache-control') || '', result.headers.get('content-type') || '')) { await result.body?.cancel().catch(() => undefined); return null }
    temp.create(); const handle = temp.open(); const reader = result.body.getReader(); let bytes = 0, headLength = 0; const header = new Uint8Array(12)
    try { while (true) { const part = await reader.read(); if (part.done) break; bytes += part.value.byteLength; if (bytes > perFile[kind] || kind === 'browse' && epoch !== browseEpoch) throw new Error('cache-invalidated'); if (headLength < 12) { const length = Math.min(12-headLength, part.value.byteLength); header.set(part.value.subarray(0,length),headLength);headLength+=length } handle.writeBytes(part.value) } }
    finally { handle.close(); await reader.cancel().catch(() => undefined) }
    if (headLength !== 12 || !validHeroImageHeader(header) || header[0] !== 82 || header[1] !== 73 || header[2] !== 70 || header[3] !== 70 || declared > 0 && bytes !== declared || kind === 'browse' && epoch !== browseEpoch) return null
    temp.move(file); return file.uri
  } catch { return null } finally { clearTimeout(timer); try { if (temp.exists && temp.uri !== file.uri) temp.delete() } catch { /* managed partial only */ } }
}
export function loadPublicImage(kind: PublicImageCacheClass, uri: string) {
  const hit = peekPublicImage(kind, uri); if (hit) return Promise.resolve(hit)
  if (!publicImageCacheName(uri,kind)) return Promise.resolve(null)
  const key = `${kind}:${uri}`; const existing = pending.get(key); if (existing) return existing
  if (pending.size >= 2) return Promise.resolve(null)
  const epoch = browseEpoch
  const result = serial.then(() => store(kind,uri,epoch), () => store(kind,uri,epoch)).finally(() => pending.delete(key)); serial = result; pending.set(key,result); return result
}
export function browsingCacheSize() { try { return managed('browse').reduce((n,file) => n + (file.info().size || 0),0) } catch { return 0 } }
export async function clearBrowsingImageCache() {
  browseEpoch++; let freed = 0, skipped = 0
  // Serialize with downloads; an already queued stale write cannot repopulate this folder.
  const task = serial.then(() => { for (const file of managed('browse')) { const size = file.info().size || 0; if (retainCount.has(file.uri)) { skipped += size; continue } file.delete(); freed += size } return { freed, skipped } })
  serial = task.catch(() => undefined); return task
}
