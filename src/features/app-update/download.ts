import { Directory, File, Paths } from 'expo-file-system'
import { fetch } from 'expo/fetch'
import { downloadUpdateApk, type DownloadIO } from './download-core'
import { androidUpdateNative } from './native'
import type { UpdateManifest } from './model'
import { cleanupUpdateCacheEntries } from './cleanup-cache-core'

const directory = new Directory(Paths.cache, 'ecfc-updates')

const io: DownloadIO = {
  fetch: (url, signal) => fetch(url, { method: 'GET', redirect: 'manual', credentials: 'omit', signal }),
  exists: async (uri) => new File(uri).exists,
  remove: async (uri) => { const file = new File(uri); if (file.exists) file.delete() },
  open: async (uri) => {
    directory.create({ idempotent: true, intermediates: true })
    const file = new File(uri)
    file.create({ overwrite: true, intermediates: true })
    return file.writableStream().getWriter()
  },
  move: async (from, to) => { await new File(from).move(new File(to), { overwrite: true }) },
  verify: (uri, versionCode, apkSha256) => androidUpdateNative.verifyApk(uri, versionCode, apkSha256),
  availableDiskSpace: () => Paths.availableDiskSpace,
}

export async function cleanupExpiredAndroidUpdates(now = Date.now()) {
  directory.create({ idempotent: true, intermediates: true })
  const entries = directory.list().filter((entry): entry is File => entry instanceof File).map((file) => ({
    uri: file.uri,
    name: file.name,
    lastModified: file.lastModified,
  }))
  await cleanupUpdateCacheEntries(entries, async (uri) => {
    const file = new File(uri)
    if (file.exists) file.delete()
  }, now)
}

export async function prepareAndroidUpdate(update: UpdateManifest, onProgress: (percent: number | null) => void, signal: AbortSignal) {
  directory.create({ idempotent: true, intermediates: true })
  const temp = new File(directory, `ecfc-${update.versionCode}.part`)
  const apk = new File(directory, `ecfc-${update.versionCode}.apk`)
  return downloadUpdateApk(update, temp.uri, apk.uri, io, onProgress, signal)
}
