export type DisposableValue = Readonly<{ dispose: () => void }>

type Entry<T extends DisposableValue> = {
  value: T
  references: number
  lastUsed: number
  discard: boolean
}

type PendingDisposal<T extends DisposableValue> = {
  entry: Entry<T>
  timer: ReturnType<typeof setTimeout>
}

export type ResourceLease<T> = Readonly<{
  value: T
  release: () => void
}>

/** Small LRU for native resources that remain alive while a view uses them. */
export class RefCountedCache<T extends DisposableValue> {
  private readonly entries = new Map<string, Entry<T>>()
  private readonly pendingDisposals = new Map<string, PendingDisposal<T>>()
  private sequence = 0

  constructor(private readonly capacity: number, private readonly disposalGraceMs = 0) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Cache capacity must be a positive integer.')
    if (!Number.isFinite(disposalGraceMs) || disposalGraceMs < 0) throw new Error('Cache disposal grace must be a nonnegative duration.')
  }

  acquire(key: string, create: () => T): ResourceLease<T> {
    let entry = this.entries.get(key)
    if (!entry) {
      const pending = this.pendingDisposals.get(key)
      if (pending) {
        clearTimeout(pending.timer)
        this.pendingDisposals.delete(key)
        entry = pending.entry
        entry.discard = false
        this.entries.set(key, entry)
      }
    }
    if (!entry) {
      entry = { value: create(), references: 0, lastUsed: 0, discard: false }
      this.entries.set(key, entry)
    }
    entry.references += 1
    entry.lastUsed = ++this.sequence
    let released = false

    return {
      value: entry.value,
      release: () => {
        if (released) return
        released = true
        entry!.references = Math.max(0, entry!.references - 1)
        if (entry!.discard && entry!.references === 0) this.disposeEntry(key, entry!, true)
        this.prune()
      },
    }
  }

  clear() {
    for (const [key, entry] of this.entries) {
      if (entry.references === 0) this.disposeEntry(key, entry, true)
      else entry.discard = true
    }
    for (const [key, pending] of this.pendingDisposals) {
      clearTimeout(pending.timer)
      this.pendingDisposals.delete(key)
      pending.entry.value.dispose()
    }
  }

  get size() { return this.entries.size }

  getReferenceCount(key: string) { return this.entries.get(key)?.references ?? 0 }

  private prune() {
    while (this.entries.size > this.capacity) {
      let candidate: [string, Entry<T>] | undefined
      for (const pair of this.entries) {
        const [key, entry] = pair
        if (entry.references === 0 && (!candidate || entry.lastUsed < candidate[1].lastUsed)) candidate = [key, entry]
      }
      if (!candidate) return
      this.disposeEntry(candidate[0], candidate[1])
    }
  }

  private disposeEntry(key: string, entry: Entry<T>, immediate = false) {
    if (this.entries.get(key) !== entry) return
    this.entries.delete(key)
    if (immediate || this.disposalGraceMs === 0) {
      entry.value.dispose()
      return
    }

    let pending: PendingDisposal<T>
    pending = {
      entry,
      timer: setTimeout(() => {
        if (this.pendingDisposals.get(key) !== pending) return
        this.pendingDisposals.delete(key)
        entry.value.dispose()
      }, this.disposalGraceMs),
    }
    this.pendingDisposals.set(key, pending)
  }
}
