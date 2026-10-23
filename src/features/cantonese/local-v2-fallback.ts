/** Cantonese-only Beta fallback statuses. Authentication and rate limits stay Server-owned. */
export function canUseLocalCantoneseV2Fallback(status: number) {
  return status === 0 || status === 404 || status === 405 || status >= 500
}
