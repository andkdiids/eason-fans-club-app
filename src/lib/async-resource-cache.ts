export type DisposableResource = Readonly<{ dispose: () => void }>

type Entry<T extends DisposableResource> = {
  promise: Promise<T>
  value: T | null
  references: number
  lastUsed: number
  discard: boolean
}

type PendingDisposal<T extends DisposableResource> = {
  entry: Entry<T>
  timer: ReturnType<typeof setTimeout>
}

export type AsyncResourceLease<T> = Readonly<{ value: T; release: () => void }>

/** Deduplicates asynchronous native resource creation and protects in-use resources from LRU eviction. */
export class AsyncResourceCache<T extends DisposableResource> {
  private readonly entries = new Map<string, Entry<T>>()
  private readonly pendingDisposals = new Map<string, PendingDisposal<T>>()
  private sequence = 0

  constructor(private readonly capacity: number, private readonly disposalGraceMs = 500) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Cache capacity must be a positive integer.')
    if (!Number.isFinite(disposalGraceMs) || disposalGraceMs < 0) throw new Error('Cache disposal grace must be a nonnegative duration.')
  }

  acquire(key: string, load: () => Promise<T>): Promise<AsyncResourceLease<T>> {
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
      let created!: Entry<T>
      const promise = Promise.resolve().then(load).then((value) => {
        created.value = value
        if (created.discard && created.references === 0) {
          value.dispose()
          created.value = null
        }
        return value
      }, (error: unknown) => {
        if (this.entries.get(key) === created) this.entries.delete(key)
        throw error
      })
      created = {
        promise,
        value: null,
        references: 0,
        lastUsed: 0,
        discard: false,
      }
      entry = created
      this.entries.set(key, created)
    }

    const leasedEntry = entry
    leasedEntry.references += 1
    leasedEntry.lastUsed = ++this.sequence
    let released = false
    const release = () => {
      if (released) return
      released = true
      leasedEntry.references = Math.max(0, leasedEntry.references - 1)
      if (leasedEntry.discard && leasedEntry.references === 0 && leasedEntry.value) {
        leasedEntry.value.dispose()
        leasedEntry.value = null
      } else this.prune()
    }

    return leasedEntry.promise.then((value) => ({ value, release }), (error: unknown) => {
      release()
      throw error
    })
  }

  clear() {
    for (const [key, entry] of this.entries) {
      if (entry.references === 0 && entry.value) this.disposeEntry(key, entry, true)
      else {
        entry.discard = true
        this.entries.delete(key)
      }
    }
    for (const [key, pending] of this.pendingDisposals) {
      clearTimeout(pending.timer)
      this.pendingDisposals.delete(key)
      pending.entry.value?.dispose()
      pending.entry.value = null
    }
  }

  has(key: string) { return this.entries.has(key) || this.pendingDisposals.has(key) }
  get size() { return this.entries.size }

  private prune() {
    while (this.entries.size > this.capacity) {
      let candidate: [string, Entry<T>] | undefined
      for (const pair of this.entries) {
        const [key, entry] = pair
        if (entry.references === 0 && entry.value && (!candidate || entry.lastUsed < candidate[1].lastUsed)) candidate = [key, entry]
      }
      if (!candidate) return
      this.disposeEntry(candidate[0], candidate[1])
    }
  }

  private disposeEntry(key: string, entry: Entry<T>, immediate = false) {
    if (this.entries.get(key) !== entry) return
    this.entries.delete(key)
    if (immediate || this.disposalGraceMs === 0 || !entry.value) {
      entry.value?.dispose()
      entry.value = null
      return
    }

    let pending: PendingDisposal<T>
    pending = {
      entry,
      timer: setTimeout(() => {
        if (this.pendingDisposals.get(key) !== pending) return
        this.pendingDisposals.delete(key)
        pending.entry.value?.dispose()
        pending.entry.value = null
      }, this.disposalGraceMs),
    }
    this.pendingDisposals.set(key, pending)
  }
}
