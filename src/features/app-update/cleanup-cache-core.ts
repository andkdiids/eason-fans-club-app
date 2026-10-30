export const UPDATE_APK_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000

type UpdateCacheEntry = { uri: string; name: string; lastModified: number | null }

export async function cleanupUpdateCacheEntries(
  entries: readonly UpdateCacheEntry[],
  remove: (uri: string) => Promise<void>,
  now = Date.now(),
) {
  const removals: Promise<void>[] = []
  for (const entry of entries) {
    if (!/^ecfc-\d+\.(?:apk|part)$/.test(entry.name)) continue
    if (entry.name.endsWith('.part')) {
      removals.push(remove(entry.uri))
      continue
    }
    if (entry.lastModified !== null && Number.isFinite(entry.lastModified) && now - entry.lastModified > UPDATE_APK_CACHE_TTL_MS) {
      removals.push(remove(entry.uri))
    }
  }
  await Promise.all(removals)
}
