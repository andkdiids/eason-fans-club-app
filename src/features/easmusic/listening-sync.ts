import type { ListeningEvent, ListeningStats } from './native'
import { listeningUpload } from './music-library'

/** Bounded catch-up; identity is rechecked after every asynchronous boundary. */
export async function syncListeningQueue(deps: {
  owner: string
  currentOwner(): string | null
  pending(owner: string): Promise<ListeningEvent[]>
  upload(events: ListeningEvent[]): Promise<{ acknowledgedEventIds: string[]; rejectedEventIds?: string[]; stats: ListeningStats }>
  ack(owner: string, ids: string[]): Promise<unknown>
  reject?(owner: string, ids: string[]): Promise<unknown>
}) {
  let stats: ListeningStats | null = null
  for (let batch = 0; batch < 8; batch += 1) {
    if (deps.currentOwner() !== deps.owner) return stats
    const pending = await deps.pending(deps.owner)
    if (deps.currentOwner() !== deps.owner || !pending.length) return stats
    const events = listeningUpload(pending)
    const response = await deps.upload(events)
    if (deps.currentOwner() !== deps.owner) return stats
    const requested = new Set(events.map(event => event.eventId))
    const ids = [...new Set(response.acknowledgedEventIds)].filter(id => requested.has(id))
    const rejected = [...new Set(response.rejectedEventIds || [])].filter(id => requested.has(id))
    if (rejected.some(id => ids.includes(id))) throw new Error('LISTENING_SYNC_AMBIGUOUS_RESPONSE')
    if (!ids.length && !rejected.length) throw new Error('LISTENING_SYNC_NOT_ACKNOWLEDGED')
    if (ids.length) await deps.ack(deps.owner, ids)
    if (deps.currentOwner() !== deps.owner) return stats
    if (rejected.length) {
      if (!deps.reject) throw new Error('LISTENING_REJECTIONS_NOT_ARCHIVED')
      await deps.reject(deps.owner, rejected)
    }
    stats = response.stats
    if (pending.length < 30) return stats
  }
  return stats
}
