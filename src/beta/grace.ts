import { BETA_CONFIG_CACHE_GRACE_MS } from './constants'

export function withinGrace(timestamp: number | null, now = Date.now()) {
  return timestamp !== null && now - timestamp >= 0 && now - timestamp <= BETA_CONFIG_CACHE_GRACE_MS
}
