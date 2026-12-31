// Bounded in-memory read snapshots. No private response is persisted to disk.
// Generation changes purge data and fence late results. Only opt-in display resources use this cache.
type Entry = { value: unknown; at: number; bytes: number }
const LIMIT = 64
const MAX_BYTES = 4 * 1024 * 1024
const ENTRY_BYTES = 512 * 1024
export class SessionReadCache {
  private generation: number | null = null
  private entries = new Map<string, Entry>()
  private pending = new Map<string, Promise<unknown>>()
  constructor(private current: () => number, private clock: () => number = Date.now) {}
  private sync() {
    const generation = this.current()
    if (this.generation !== generation) { this.generation = generation; this.entries.clear(); this.pending.clear() }
    return generation
  }
  peek<T>(key: string, maxAgeMs: number): T | null {
    this.sync()
    const entry = this.entries.get(key)
    if (!entry || this.clock() - entry.at > maxAgeMs) { this.entries.delete(key); return null }
    this.entries.delete(key); this.entries.set(key, entry)
    return entry.value as T
  }
  put<T>(key: string, value: T, generation: number) {
    if (generation !== this.sync()) return
    let bytes: number
    try { bytes = JSON.stringify(value).length * 2 } catch { return }
    if (!bytes || bytes > ENTRY_BYTES) return
    this.entries.delete(key); this.entries.set(key, { value, at: this.clock(), bytes })
    let total = [...this.entries.values()].reduce((sum, entry) => sum + entry.bytes, 0)
    while (this.entries.size > LIMIT || total > MAX_BYTES) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      total -= this.entries.get(oldest)!.bytes; this.entries.delete(oldest)
    }
  }
  forget(key: string) { this.sync(); this.entries.delete(key); this.pending.delete(key) }
  forgetPrefix(prefix: string) {
    this.sync()
    for (const key of this.entries.keys()) if (key.startsWith(prefix)) this.entries.delete(key)
    for (const key of this.pending.keys()) if (key.startsWith(prefix)) this.pending.delete(key)
  }
  read<T>(key: string, load: () => Promise<T>, freshMs = 0, force = false): Promise<T> {
    const generation = this.sync()
    if (!force && freshMs > 0) {
      const entry = this.entries.get(key)
      if (entry && this.clock() - entry.at <= freshMs) { const cached = this.peek<T>(key, freshMs); if (cached !== null) return Promise.resolve(cached) }
    }
    const existing = this.pending.get(key)
    if (existing) return existing as Promise<T>
    const promise = Promise.resolve().then(load).then(value => {
      if (generation === this.sync() && this.pending.get(key) === promise) this.put(key, value, generation)
      return value
    }).catch((error: unknown) => {
      const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined
      if (generation === this.sync() && this.pending.get(key) === promise && (status === 401 || status === 403 || status === 404 || status === 410)) this.entries.delete(key)
      throw error
    }).finally(() => { if (generation === this.sync() && this.pending.get(key) === promise) this.pending.delete(key) })
    this.pending.set(key, promise)
    return promise
  }
}
export const beijingDay = (now = Date.now()) => new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
