import { validateDownloadRedirect, validateDownloadUrl, type UpdateManifest } from './model'

type DownloadResponse = { status: number; headers: { get(name: string): string | null }; body: ReadableStream<Uint8Array> | null }
type DownloadWriter = { write(chunk: Uint8Array): Promise<void>; close(): Promise<void>; abort(): Promise<void> }
export type DownloadIO = {
  fetch: (url: string, signal: AbortSignal) => Promise<DownloadResponse>
  exists: (uri: string) => Promise<boolean>
  remove: (uri: string) => Promise<void>
  open: (uri: string) => Promise<DownloadWriter>
  move: (from: string, to: string) => Promise<void>
  verify: (uri: string, versionCode: number, apkSha256: string) => Promise<void>
  availableDiskSpace: () => number | null
}

const MAX_APK_BYTES = 1024 * 1024 * 1024
const NETWORK_IDLE_TIMEOUT_MS = 60_000

export async function downloadUpdateApk(update: UpdateManifest, tempUri: string, apkUri: string, io: DownloadIO, onProgress: (percent: number | null) => void, externalSignal?: AbortSignal) {
  const initialUrl = validateDownloadUrl(update.downloadUrl)
  if (await io.exists(apkUri)) {
    try {
      await io.verify(apkUri, update.versionCode, update.apkSha256)
      onProgress(100)
      return apkUri
    } catch { await io.remove(apkUri) }
  }
  await io.remove(tempUri)
  const abort = new AbortController()
  const abortFromCaller = () => abort.abort()
  if (externalSignal?.aborted) abort.abort()
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true })
  let timer: ReturnType<typeof setTimeout> | undefined
  let writer: DownloadWriter | null = null
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  let promoted = false
  const resetTimeout = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => abort.abort(), NETWORK_IDLE_TIMEOUT_MS)
  }
  try {
    let url = initialUrl
    let response: DownloadResponse | null = null
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      resetTimeout()
      response = await io.fetch(url, abort.signal)
      if (response.status < 300 || response.status >= 400) break
      const location = response.headers.get('location')
      await response.body?.cancel().catch(() => undefined)
      if (!location || redirects === 5) throw new Error('INVALID_DOWNLOAD_REDIRECT')
      url = validateDownloadRedirect(initialUrl, url, location)
    }
    if (!response || response.status !== 200 || !response.body) throw new Error('DOWNLOAD_FAILED')
    const lengthHeader = response.headers.get('content-length')
    const total = lengthHeader && /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : 0
    if (!Number.isSafeInteger(total) || total > MAX_APK_BYTES) throw new Error('APK_TOO_LARGE')
    if (total > 0) {
      const available = io.availableDiskSpace()
      if (available !== null && Number.isFinite(available) && available >= 0 && available < total * 2) {
        throw new Error('INSUFFICIENT_STORAGE_SPACE')
      }
    }
    const encoded = response.headers.get('content-encoding')
    reader = response.body.getReader()
    writer = await io.open(tempUri)
    let written = 0
    let lastProgress: number | null = null
    onProgress(null)
    while (true) {
      if (abort.signal.aborted) throw new Error('DOWNLOAD_CANCELLED')
      resetTimeout()
      const chunk = await reader.read()
      if (abort.signal.aborted) throw new Error('DOWNLOAD_CANCELLED')
      if (chunk.done) break
      if (!chunk.value?.length) continue
      written += chunk.value.length
      if (written > MAX_APK_BYTES) throw new Error('APK_TOO_LARGE')
      await writer.write(chunk.value)
      const progress = total > 0 ? Math.min(99, Math.floor(written * 100 / total)) : null
      if (progress !== lastProgress) { lastProgress = progress; onProgress(progress) }
    }
    if (!written || (total > 0 && (!encoded || encoded === 'identity') && written !== total)) throw new Error('INCOMPLETE_DOWNLOAD')
    await writer.close()
    writer = null
    await io.move(tempUri, apkUri)
    promoted = true
    await io.verify(apkUri, update.versionCode, update.apkSha256)
    onProgress(100)
    return apkUri
  } catch (error) {
    await reader?.cancel().catch(() => undefined)
    await writer?.abort().catch(() => undefined)
    await io.remove(tempUri).catch(() => undefined)
    if (promoted) await io.remove(apkUri).catch(() => undefined)
    throw error
  } finally {
    if (timer) clearTimeout(timer)
    externalSignal?.removeEventListener('abort', abortFromCaller)
    abort.abort()
  }
}
