/** Display only the Server's canonical coarse User.ipRegion label. */
export function coarseProfileIpRegion(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const region = value.trim()
  if (!region || region.length > 24) return null
  // Raw addresses, coordinates, URLs, and multi-part precise locations are
  // never valid public Profile labels, even if an API regresses.
  if (/[\d.:/\\,;@#\r\n]/u.test(region)) return null
  return /^[\p{L}\p{M}\s·-]+$/u.test(region) ? region : null
}
