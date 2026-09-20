import { env } from '@/src/config/env'

export function resolveMediaUrl(value: string | null | undefined, baseUrl = env.apiBaseUrl) {
  const raw = value?.trim()
  if (!raw) return null

  if (/^(data|blob|javascript):/i.test(raw)) return null
  if (/^https?:\/\//i.test(raw)) return raw
  if (!baseUrl) return null

  try {
    const resolved = new URL(raw, `${baseUrl}/`)
    if (!['http:', 'https:'].includes(resolved.protocol)) return null
    return resolved.toString()
  } catch {
    return null
  }
}
