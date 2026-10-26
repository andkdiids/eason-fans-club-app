export type DisposableValue = Readonly<{ dispose: () => void }>

type Entry<T extends DisposableValue> = {
  value: T
  references: number
  lastUsed: number
  discard: boolean
}

export type ResourceLease<T> = Readonly<{
  value: T
  release: () => void
}>

/** Small LRU for native resources that remain alive while a view uses them. */
export class RefCountedCache<T extends DisposableValue> {
  private readonly entries = new Map<string, Entry<T>>()
  private sequence = 0

  constructor(private readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Cache capacity must be a positive integer.')
  }

  acquire(key: string, create: () => T): ResourceLease<T> {
    let entry = this.entries.get(key)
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
        if (entry!.discard && entry!.references === 0) this.disposeEntry(key, entry!)
        this.prune()
      },
    }
  }

  clear() {
    for (const [key, entry] of this.entries) {
      if (entry.references === 0) this.disposeEntry(key, entry)
      else entry.discard = true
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

  private disposeEntry(key: string, entry: Entry<T>) {
    if (this.entries.get(key) !== entry) return
    this.entries.delete(key)
    entry.value.dispose()
  }
}
