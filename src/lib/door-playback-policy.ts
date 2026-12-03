export function doorPreloadBudget(memoryBytes: number | null, freeDiskBytes: number, constrained = false) {
  return constrained || !memoryBytes || memoryBytes < 4 * 1024 ** 3 || freeDiskBytes < 512 * 1024 ** 2 ? 1 : 2
}
export function doorPreloadPostIds(items: readonly { id: string; media: readonly { id?: string; type: string }[] }[], visibleIndices: readonly number[], budget: number, visibility: Record<string, number> = {}, active: string | null = null) {
  const visible = [...visibleIndices].sort((a,b) => a-b), start = visible[0] ?? 0, end = visible.at(-1) ?? start
  if (!visible.length) return []
  const score = (i: number) => { const found = Object.entries(visibility).filter(([key]) => items[i]?.media.some(m => m.id && key.startsWith(m.id + ':'))); return found.length ? Math.max(...found.map(([,ratio]) => ratio)) : -1 }
  const current = active ? visible.find(i => items[i]?.media.some(m => m.id && active.startsWith(m.id + ':')) && score(i) !== 0) : undefined
  const candidates = visible.filter(i => score(i) !== 0).sort((a,b) => score(b) - score(a) || a-b)
  return [...new Set([...(current === undefined ? [] : [current]), ...candidates, end + 1, end + 2])].filter(i => i >= start && items[i]?.media.some(m => m.type === 'VIDEO')).slice(0, budget).map(i => items[i].id)
}
export function doorTimestamp(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() + 8 * 3600000).toISOString().slice(0,16).replace('T',' ') : ''
}
