export const SEARCH_HISTORY_LIMIT = 10

export function normalizeSearchHistory(values: readonly unknown[], limit = SEARCH_HISTORY_LIMIT) {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of values) {
    if (typeof raw !== 'string') continue
    const value = raw.trim().replace(/\s+/g, ' ')
    const key = value.toLocaleLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    result.push(value)
    if (result.length >= limit) break
  }
  return result
}
