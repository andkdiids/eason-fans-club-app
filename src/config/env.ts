export function normalizeBaseUrl(value: string | undefined) {
  const candidate = value?.trim()
  if (!candidate) return null

  try {
    const url = new URL(candidate)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    return url.toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

// This is public client configuration, not a credential. Environment values
// still take precedence for local/staging builds, while standalone APK builds
// remain connected when an ignored .env.local is not present in a worktree.
export const DEFAULT_PUBLIC_API_BASE_URL = 'https://ecfc.fans'

export function resolveApiBaseUrl(value?: string) {
  return normalizeBaseUrl(value || DEFAULT_PUBLIC_API_BASE_URL)
}

export const env = {
  apiBaseUrl: resolveApiBaseUrl(process.env.EXPO_PUBLIC_API_BASE_URL),
} as const

export function isApiConfigured() {
  return Boolean(env.apiBaseUrl)
}
