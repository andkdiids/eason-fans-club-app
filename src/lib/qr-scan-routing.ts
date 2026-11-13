export type QrScanTarget =
  | { kind: 'user'; uid: number }
  | { kind: 'post'; postId: string }
  | { kind: 'activity-redemption'; token: string }
  | { kind: 'external'; url: string; hostname: string; secure: boolean; ecfcHost: boolean }
  | { kind: 'text'; value: string }
  | { kind: 'unsupported-ecfc' }
  | { kind: 'blocked' }

const MAX_QR_LENGTH = 4096
const PUBLIC_UID = /^\d{1,15}$/
const POST_ID = /^[A-Za-z0-9_-]{1,128}$/
const ACTIVITY_TOKEN = /^[A-Za-z0-9_-]{32,256}$/
const ECFC_HOSTS = new Set(['ecfc.fans', 'www.ecfc.fans'])

function pathParts(pathname: string) {
  try {
    return pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part))
  } catch {
    return null
  }
}

function nativePathTarget(parts: string[]): QrScanTarget | null {
  if (parts.length !== 2) return null
  const [type, value] = parts
  if (type === 'user' && PUBLIC_UID.test(value)) {
    const uid = Number(value)
    return Number.isSafeInteger(uid) && uid > 0 ? { kind: 'user', uid } : null
  }
  if (type === 'post' && POST_ID.test(value)) return { kind: 'post', postId: value }
  return null
}

/** Web share cards use /posts/:id; native deep links use /post/:id. */
function ecfcWebPathTarget(parts: string[]): QrScanTarget | null {
  const native = nativePathTarget(parts)
  if (native) return native
  if (parts.length === 2 && parts[0] === 'posts' && POST_ID.test(parts[1])) {
    return { kind: 'post', postId: parts[1] }
  }
  return null
}

/** Shared by both scanners; only trusted check-in URLs or opaque tokens qualify. */
export function activityRedemptionTokenFromScan(raw: string): string | null {
  const value = raw.trim()
  if (!value || value.length > MAX_QR_LENGTH) return null
  if (ACTIVITY_TOKEN.test(value)) return value
  try {
    const url = new URL(value)
    if (url.username || url.password || url.port || url.hash) return null
    const parts = pathParts(url.pathname)
    if (!parts) return null
    const web = url.protocol === 'https:' && ECFC_HOSTS.has(url.hostname.toLowerCase())
    const native = url.protocol === 'ecfc:' && url.hostname === 'activities'
    const route = native ? ['activities', ...parts] : parts
    if ((!web && !native) || route[0] !== 'activities' || route[1] !== 'checkin') return null
    if (route.length !== 2 && route.length !== 3) return null
    const query = url.searchParams.getAll('token')
    if ([...url.searchParams.keys()].some((key) => key !== 'token') || query.length > 1) return null
    const token = route.length === 3 ? route[2] : query[0]
    if (route.length === 3 && query.length) return null
    return token && ACTIVITY_TOKEN.test(token) ? token : null
  } catch { return null }
}

export function activityRedemptionRoute(token: string) {
  return { pathname: '/admin/activity-scanner' as const, params: { scanToken: token } }
}

/** Parse scanner data into a strict allowlist; this function never executes a URI. */
export function parseQrScanPayload(raw: string): QrScanTarget {
  const value = raw.trim()
  if (!value || value.length > MAX_QR_LENGTH) return { kind: 'blocked' }
  const activityToken = activityRedemptionTokenFromScan(value)
  if (activityToken) return { kind: 'activity-redemption', token: activityToken }

  const schemeMatch = value.match(/^([A-Za-z][A-Za-z0-9+.-]*):/)
  const scheme = schemeMatch?.[1].toLowerCase()
  if (scheme === 'ecfc') {
    try {
      const parsed = new URL(value)
      if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) return { kind: 'unsupported-ecfc' }
      const parts = parsed.hostname
        ? [parsed.hostname, ...(pathParts(parsed.pathname) || [])]
        : pathParts(parsed.pathname) || []
      return nativePathTarget(parts) || { kind: 'unsupported-ecfc' }
    } catch {
      return { kind: 'unsupported-ecfc' }
    }
  }

  if (scheme === 'https' || scheme === 'http') {
    try {
      const parsed = new URL(value)
      if (!parsed.hostname || parsed.username || parsed.password || parsed.port) return { kind: 'blocked' }
      const hostname = parsed.hostname.toLowerCase()
      const ecfcHost = ECFC_HOSTS.has(hostname)
      if (ecfcHost && scheme === 'https') {
        const target = ecfcWebPathTarget(pathParts(parsed.pathname) || [])
        if (target) return target
        return { kind: 'unsupported-ecfc' }
      }
      if (ecfcHost) return { kind: 'unsupported-ecfc' }
      return { kind: 'external', url: parsed.toString(), hostname, secure: scheme === 'https', ecfcHost }
    } catch {
      return { kind: 'blocked' }
    }
  }

  if (scheme) return { kind: 'blocked' }
  return { kind: 'text', value }
}

export function qrUserRecordMatches(record: Record<string, unknown>, uid: number) {
  const value = record.uid
  return (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) && Number(value) === uid
}
