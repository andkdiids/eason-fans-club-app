import type { CloudDraft } from '@/src/types/phase4'
import { unpackComposerMedia } from '@/src/lib/native-composer-media'

export const DRAFT_BATCH_LIMIT = 50
export const DRAFT_DELETE_CONFIRMATION = '確定刪除此草稿？刪除後將無法復原。'
export const draftIdPattern = /^[a-z0-9-]{16,64}$/
export const createKeyPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export type DraftIdentity = { id: string; version: number }
export type DraftRow = DraftIdentity & { updatedAt: string } & (
  | { state: 'ACTIVE' | 'SUBMITTING'; draft: CloudDraft }
  | { state: 'PUBLISHED' | 'DELETED' }
)
export type DraftPage = { protocol: 'v2'; writesEnabled: boolean; rows: DraftRow[]; legacy: CloudDraft | null; nextCursor: string | null }
  | { protocol: 'legacy'; writesEnabled: false; rows: []; legacy: CloudDraft | null; nextCursor: null }

export const isVersion = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
export const record = (input: unknown): Record<string, unknown> | null =>
  input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : null
const strings = (input: unknown): input is string[] => Array.isArray(input) && input.every(x => typeof x === 'string')
export const isoUtc = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value

export function readCloudDraft(value: unknown): CloudDraft {
  const row = record(value)
  if (!row || typeof row.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(row.id) ||
    !isVersion(row.version) || !isoUtc(row.updatedAt) || typeof row.title !== 'string' || typeof row.content !== 'string' ||
    (row.boardId !== null && typeof row.boardId !== 'string') || !strings(row.imageUrls) || !strings(row.topicNames) ||
    (row.videoAssetIds !== undefined && !strings(row.videoAssetIds))) throw new Error('INVALID_DRAFT_PAYLOAD')
  return row as CloudDraft
}

export function readLifecycleRow(value: unknown): DraftRow {
  const row = record(value)
  if (!row || typeof row.id !== 'string' || !draftIdPattern.test(row.id) || !isVersion(row.version) || !isoUtc(row.updatedAt)) {
    throw new Error('INVALID_DRAFT_ROW')
  }
  const identity = { id: row.id, version: row.version, updatedAt: row.updatedAt }
  if (row.state === 'PUBLISHED' || row.state === 'DELETED') return { ...identity, state: row.state }
  if (row.state !== 'ACTIVE' && row.state !== 'SUBMITTING') throw new Error('INVALID_DRAFT_STATE')
  const draft = readCloudDraft(row.draft)
  if (draft.id !== row.id || draft.version !== row.version || draft.updatedAt !== row.updatedAt) throw new Error('INVALID_DRAFT_IDENTITY')
  return { ...identity, state: row.state, draft }
}

export function readDraftPage(value: unknown, expectV2 = false): DraftPage {
  const payload = record(value)
  if (!payload || payload.ok !== true) throw new Error('INVALID_DRAFT_PAGE')
  if (Array.isArray(payload.drafts) && typeof payload.writesEnabled === 'boolean') {
    const rows = payload.drafts.map(readLifecycleRow)
    const legacy = payload.legacyDraft === null ? null : readCloudDraft(payload.legacyDraft)
    const next = payload.nextCursor ?? null
    if ((next !== null && (typeof next !== 'string' || !draftIdPattern.test(next))) || new Set(rows.map(x => x.id)).size !== rows.length) {
      throw new Error('INVALID_DRAFT_PAGE')
    }
    return { protocol: 'v2', writesEnabled: payload.writesEnabled, rows, legacy, nextCursor: next }
  }
  if (expectV2 || 'drafts' in payload || 'writesEnabled' in payload || (payload.draftCount !== 0 && payload.draftCount !== 1) ||
    (payload.draftCount === 0) !== (payload.draft === null)) throw new Error('INVALID_DRAFT_PROTOCOL')
  return { protocol: 'legacy', writesEnabled: false, rows: [], legacy: payload.draft === null ? null : readCloudDraft(payload.draft), nextCursor: null }
}

export function readBatchSelection(identities: readonly DraftIdentity[]) {
  const unique = new Set<string>()
  if (!identities.length || identities.length > DRAFT_BATCH_LIMIT || identities.some(({ id, version }) => {
    if (!draftIdPattern.test(id) || !isVersion(version) || unique.has(id)) return true
    unique.add(id)
    return false
  })) throw new Error('INVALID_DRAFT_SELECTION')
  return identities.map(({ id, version }) => ({ id, version }))
}

export function compatibleNativeDraft(draft: CloudDraft) {
  const settings = record(draft.publishSettings)
  try { unpackComposerMedia(draft) } catch { return false }
  return Boolean(draft.pendingSticker == null &&
    !draft.topicNames.length && (draft.publishSettings == null || (settings &&
      (!settings.visibility || settings.visibility === 'PUBLIC') &&
      (settings.mode === 'IMMEDIATE' || settings.mode === 'SCHEDULED') &&
      typeof settings.scheduledLocal === 'string' &&
      Object.keys(settings).every(key => ['visibility', 'mode', 'scheduledLocal'].includes(key))
    )))
}

export function mergeDraftPage(previous: readonly DraftRow[], incoming: readonly DraftRow[], terminal: ReadonlySet<string>, replaceList = true) {
  const byId = new Map(previous.map(row => [row.id, row]))
  const combined = new Map<string, DraftRow>()
  if (!replaceList) for (const row of previous) if (!terminal.has(row.id)) combined.set(row.id, row)
  for (const row of incoming) {
    if (terminal.has(row.id) || row.state === 'DELETED' || row.state === 'PUBLISHED') { combined.delete(row.id); continue }
    const known = byId.get(row.id)
    if (known?.state === 'DELETED' || known?.state === 'PUBLISHED') continue
    combined.set(row.id, known && known.version > row.version ? known : row)
  }
  return [...combined.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
}

// Reconcile a response lost in transit using its original snapshot before advancing edits.
export class DraftSaveReplay<T> {
  private pending: T | null = null
  get hasPending() { return this.pending !== null }

  async save<R>(snapshot: T, send: (value: T) => Promise<R>, definitive: (error: unknown) => boolean): Promise<R> {
    const write = async (value: T) => {
      this.pending = value
      try {
        const saved = await send(value)
        this.pending = null
        return saved
      } catch (error) {
        if (definitive(error)) this.pending = null
        throw error
      }
    }
    const previous = this.pending
    if (previous !== null) {
      const saved = await write(previous)
      if (JSON.stringify(previous) === JSON.stringify(snapshot)) return saved
    }
    return write(snapshot)
  }
}

export function canConfirmDraftSelection(captured: readonly DraftIdentity[], rows: readonly DraftRow[]) {
  return captured.every(item => rows.some(row => row.id === item.id && row.version === item.version && row.state === 'ACTIVE'))
}
