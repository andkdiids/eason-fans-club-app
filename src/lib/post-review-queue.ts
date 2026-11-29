import type { AdminReviewItem, ReviewDecision } from './admin-review'

export type ReviewOperation = Readonly<{
  item: AdminReviewItem
  decision: ReviewDecision
  reason: string
}>
export type ReviewOutcome = 'SERVER_CONFIRMED' | 'FAILED' | 'ALREADY_HANDLED'
export type ReviewRecord = ReviewOperation & { status: 'LOCAL_PENDING' | ReviewOutcome }

export function reviewErrorStatus(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error ? error.status : null
}

export const POST_REVIEW_MAX_PENDING = 16

export function createPostReviewQueue(api: {
  submit: (operation: ReviewOperation) => Promise<void>
  lookup: (id: string, type: AdminReviewItem['sourceType']) => Promise<AdminReviewItem>
  update: (records: readonly ReviewRecord[]) => void
  confirmed?: (operation: ReviewOperation) => void
  denied: () => void
  abandoned: (count: number) => void
}, concurrency = 2) {
  const records = new Map<string, ReviewRecord>()
  const waiting: ReviewOperation[] = []
  let running = 0
  let stopped = false
  let uncertainAtClose = 0

  function notify() {
    api.update([...records.values()])
  }

  function stop() {
    if (stopped) return
    stopped = true
    waiting.length = 0
    uncertainAtClose = [...records.values()].filter(record => record.status === 'LOCAL_PENDING' || record.status === 'FAILED').length
    if (uncertainAtClose) api.abandoned(uncertainAtClose)
    records.clear()
  }

  function deny() {
    stop()
    api.denied()
  }

  async function run(operation: ReviewOperation) {
    let status: ReviewOutcome = 'SERVER_CONFIRMED'
    let item = operation.item
    try {
      await api.submit(operation)
    } catch (error) {
      status = 'FAILED'
      const code = reviewErrorStatus(error)
      if (!stopped && (code === 401 || code === 403)) deny()
      if (!stopped && code === 409) {
        try {
          item = await api.lookup(item.id, item.sourceType)
          if (item.status !== 'PENDING') status = 'ALREADY_HANDLED'
        } catch (lookupError) {
          const lookupCode = reviewErrorStatus(lookupError)
          if (!stopped && (lookupCode === 401 || lookupCode === 403)) deny()
          else if (lookupCode === 404) status = 'ALREADY_HANDLED'
        }
      }
    } finally {
      if (!stopped) {
        if (status === 'SERVER_CONFIRMED') api.confirmed?.(operation)
        records.set(reviewItemKey(operation.item), { ...operation, item, status })
        notify()
      }
      running--
      drain()
    }
  }

  function drain() {
    while (!stopped && running < concurrency && waiting.length) {
      const operation = waiting.shift()!
      running++
      void run(operation)
    }
  }

  return {
    enqueue(operation: ReviewOperation) {
      const key = reviewItemKey(operation.item)
      if (stopped || records.has(key) || operation.item.status !== 'PENDING' || running + waiting.length >= POST_REVIEW_MAX_PENDING) return false
      records.set(key, { ...operation, status: 'LOCAL_PENDING' })
      waiting.push(operation)
      notify()
      drain()
      return true
    },
    forgetFailed(id: string, type: AdminReviewItem['sourceType'] = 'POST') {
      const key = reviewItemKey({ id, sourceType: type })
      if (records.get(key)?.status !== 'FAILED') return false
      return records.delete(key)
    },
    stop,
  }
}

export function reviewItemKey(item: Pick<AdminReviewItem, 'id' | 'sourceType'>): string {
  return item.sourceType === 'POST' ? item.id : `${item.sourceType}:${item.id}`
}

export function mergePendingPosts(current: readonly AdminReviewItem[], incoming: readonly AdminReviewItem[], excluded: ReadonlySet<string>) {
  const unique = new Map(current.map(item => [reviewItemKey(item), item]))
  for (const item of incoming) {
    const key = reviewItemKey(item)
    if (item.status === 'PENDING' && !excluded.has(key) && !unique.has(key)) unique.set(key, item)
  }
  return [...unique.values()]
}

export function reviewImageSize(width: number, limit: number, aspect: number) {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1.25
  const height = Math.min(limit, width / ratio)
  return { width: Math.min(width, height * ratio), height }
}

export function reviewTextCardHeight(stageHeight: number, contentHeight: number) {
  return Math.min(Math.max(1, stageHeight - 8), Math.max(144, contentHeight + 2))
}

export function reviewPhotoLayout({ width, height, aspect, hasText, hasControls, allowSplit }: {
  width: number
  height: number
  aspect?: number
  hasText: boolean
  hasControls: boolean
  allowSplit: boolean
}) {
  const split = allowSplit && aspect !== undefined && aspect > 0 && aspect < 1
  const available = Math.max(1, height - 10 - (hasControls ? 44 : 0))
  const limit = hasText && !split ? Math.min(available * 0.66, Math.max(1, available - 112)) : available
  return { split, image: reviewImageSize(Math.max(1, split ? width * 0.48 : width), Math.max(1, limit), aspect ?? 1.25) }
}
