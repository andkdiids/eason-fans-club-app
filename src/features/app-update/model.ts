import { DEFAULT_PUBLIC_API_BASE_URL } from '@/src/config/env'

export const UPDATE_FALLBACK_NOTE = '本次更新包含功能优化与问题修复。'
export const UPDATE_PACKAGE = 'fans.ecfc.app'
export const ANDROID_DOWNLOAD_PATH = '/api/app/download/android'
export const ANDROID_DOWNLOAD_URL = `${DEFAULT_PUBLIC_API_BASE_URL}${ANDROID_DOWNLOAD_PATH}`

export type InstalledVersion = { packageName: string; versionName: string; versionCode: number }
export type UpdateManifest = {
  platform: 'android'
  versionName: string
  versionCode: number
  minimumVersionCode: number
  forceUpdate: boolean
  downloadUrl: string
  apkSha256: string
  size?: number
  releaseNotes: string[]
  publishedAt?: string
}

function secureUrl(value: string, base?: string) {
  // URL normalizes an explicit :443 away; reject explicit ports before parsing.
  if (/^https:\/\/[^/?#]*:\d+(?:[/?#]|$)/i.test(value)) throw new Error('UNSAFE_DOWNLOAD_URL')
  const url = new URL(value, base)
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) throw new Error('UNSAFE_DOWNLOAD_URL')
  return url
}

export function validateDownloadUrl(value: string): string {
  const url = secureUrl(value)
  if (url.origin !== DEFAULT_PUBLIC_API_BASE_URL || url.pathname !== ANDROID_DOWNLOAD_PATH || url.search) throw new Error('UNSAFE_DOWNLOAD_URL')
  return url.toString()
}

export function validateDownloadRedirect(initialUrl: string, currentUrl: string, location: string): string {
  validateDownloadUrl(initialUrl)
  secureUrl(currentUrl)
  const target = secureUrl(location, currentUrl)
  const hostname = target.hostname.toLowerCase()
  const ipLiteral = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || /^\[[0-9a-f:]+\]$/i.test(hostname)
  const isReleaseObject = target.pathname.toLowerCase().endsWith('.apk')
  if (ipLiteral || hostname !== 'media.ecfc.fans' || !isReleaseObject) throw new Error('UNSAFE_DOWNLOAD_REDIRECT')
  return target.toString()
}

function positiveVersionCode(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2_100_000_000
}

export function parseUpdateManifest(value: unknown): UpdateManifest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('INVALID_UPDATE_MANIFEST')
  const data = value as Record<string, unknown>
  if (data.platform !== 'android' || typeof data.versionName !== 'string' || !data.versionName.trim() || data.versionName.length > 80 ||
      !positiveVersionCode(data.versionCode) || !positiveVersionCode(data.minimumVersionCode) || data.minimumVersionCode > data.versionCode ||
      typeof data.forceUpdate !== 'boolean' || typeof data.downloadUrl !== 'string' || data.downloadUrl.length > 4096 ||
      typeof data.apkSha256 !== 'string' || !/^[a-f\d]{64}$/i.test(data.apkSha256)) {
    throw new Error('INVALID_UPDATE_MANIFEST')
  }
  if (data.size !== undefined && (typeof data.size !== 'number' || !Number.isSafeInteger(data.size) || data.size <= 0)) throw new Error('INVALID_UPDATE_MANIFEST')
  if (data.releaseNotes !== undefined && (!Array.isArray(data.releaseNotes) || data.releaseNotes.length > 50 || data.releaseNotes.some((note) => typeof note !== 'string' || note.length > 500))) throw new Error('INVALID_UPDATE_MANIFEST')
  const releaseNotes = (data.releaseNotes as string[] | undefined)?.map((note) => note.trim()).filter(Boolean) || []
  return {
    platform: 'android', versionName: data.versionName.trim(), versionCode: data.versionCode,
    minimumVersionCode: data.minimumVersionCode, forceUpdate: data.forceUpdate,
    downloadUrl: validateDownloadUrl(data.downloadUrl),
    apkSha256: data.apkSha256.toLowerCase(),
    ...(typeof data.size === 'number' ? { size: data.size } : {}),
    releaseNotes: releaseNotes.length ? releaseNotes : [UPDATE_FALLBACK_NOTE],
    ...(typeof data.publishedAt === 'string' && data.publishedAt ? { publishedAt: data.publishedAt } : {}),
  }
}

export function compareUpdate(local: InstalledVersion, remote: UpdateManifest) {
  if (local.packageName !== UPDATE_PACKAGE || !local.versionName || !positiveVersionCode(local.versionCode)) throw new Error('INVALID_INSTALLED_VERSION')
  const available = remote.versionCode > local.versionCode
  return { available, mandatory: available && (remote.forceUpdate || local.versionCode < remote.minimumVersionCode) }
}
