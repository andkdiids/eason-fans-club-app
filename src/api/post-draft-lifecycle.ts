import { ApiError, apiClient, type ApiClient } from '@/src/api/client'
import { createKeyPattern, draftIdPattern, isoUtc, isVersion, readBatchSelection, readCloudDraft, readDraftPage, readLifecycleRow, record, type DraftIdentity } from '@/src/lib/post-draft-lifecycle'
import type { CloudDraft } from '@/src/types/phase4'
import type { RichTextContent } from '@/src/types/post'
import type { ComposerMediaOrder } from '@/src/lib/native-composer-media'
import type { PostExpiryType } from '@/src/lib/post-scheduling'

const endpoint = '/api/posts/draft'
const versionHeader = { 'X-Post-Draft-Lifecycle': '2' }
type Client = Pick<ApiClient, 'get' | 'put' | 'request' | 'post'>
export type DraftPayload = { boardId: string; title: string; content: string; richContent: RichTextContent; imageUrls: string[]; videoAssetIds?: string[]; mediaOrder?: ComposerMediaOrder;
  expiryType?: PostExpiryType | null; publishSettings?: { visibility: 'PUBLIC'; mode: 'IMMEDIATE' | 'SCHEDULED'; scheduledLocal: string } }
export type DraftCreatePayload = Omit<DraftPayload, 'publishSettings'> & {publishMode?: 'IMMEDIATE' | 'SCHEDULED'; scheduledPublishAt?: string}
export type DraftPublishReceipt = { post: { id: string }; publicationStatus?: string; videoProcessingStatus?: 'PROCESSING' | 'FAILED'; message?: string }

export async function listOwnerDrafts(input: { after?: string; ids?: readonly string[] } = {}, client: Client = apiClient) {
  const params = new URLSearchParams()
  if (input.ids) {
    if (!input.ids.length || input.ids.length > 50 || input.ids.some(id => !draftIdPattern.test(id))) throw new Error('INVALID_DRAFT_ID')
    for (const id of input.ids) params.append('id', id)
  } else if (input.after) {
    if (!draftIdPattern.test(input.after)) throw new Error('INVALID_DRAFT_CURSOR')
    params.set('after', input.after)
  }
  const query = params.toString()
  const exact = Boolean(input.ids || input.after)
  try {
    const page = readDraftPage(await client.get<unknown>(endpoint + (query ? '?' + query : ''), { authenticated: true, headers: versionHeader }), exact)
    if (input.ids && (page.rows.some(row => !input.ids!.includes(row.id)) || (page.legacy && !input.ids.includes(page.legacy.id)))) {
      throw new Error('INVALID_DRAFT_IDENTITY')
    }
    return page
  } catch (error) {
    if (exact || !(error instanceof ApiError) || error.status !== 404 || error.code !== 'DRAFT_LIFECYCLE_DISABLED') throw error
    const legacy = readDraftPage(await client.get<unknown>(endpoint, { authenticated: true }))
    if (legacy.protocol !== 'legacy') throw new Error('INVALID_DRAFT_PROTOCOL')
    return legacy
  }
}

export async function saveOwnerDraft(id: string, version: number | null, payload: DraftPayload, client: Client = apiClient) {
  if (!draftIdPattern.test(id) || (version === null ? !createKeyPattern.test(id) : !isVersion(version))) throw new Error('INVALID_DRAFT_ID')
  const result = record(await client.put<unknown>(endpoint, { ...payload, draftId: id, expectedVersion: version }, { authenticated: true, headers: versionHeader }))
  const row = readLifecycleRow(result?.draft)
  if (result?.ok !== true || row.id !== id || row.state !== 'ACTIVE') throw new Error('INVALID_DRAFT_SAVE_RECEIPT')
  return row
}

export async function adoptOwnerLegacyDraft(draft: CloudDraft, client: Client = apiClient) {
  if (!draftIdPattern.test(draft.id) || !isVersion(draft.version)) throw new Error('INVALID_DRAFT_ID')
  const result = record(await client.put<unknown>(endpoint, { draftId: draft.id, expectedVersion: draft.version, adoptLegacy: true }, { authenticated: true, headers: versionHeader }))
  const row = readLifecycleRow(result?.draft)
  if (result?.ok !== true || row.id !== draft.id || row.state !== 'ACTIVE') throw new Error('INVALID_DRAFT_SAVE_RECEIPT')
  return row
}

export async function deleteOwnerDrafts(identities: readonly DraftIdentity[], client: Client = apiClient) {
  const drafts = readBatchSelection(identities)
  const result = record(await client.request<unknown>(endpoint, { method: 'DELETE', body: { drafts }, authenticated: true, headers: versionHeader }))
  if (result?.ok !== true || !Array.isArray(result.deleted) || result.deleted.length !== drafts.length ||
    new Set(result.deleted).size !== drafts.length || drafts.some(row => !(result.deleted as unknown[]).includes(row.id))) {
    throw new Error('UNCONFIRMED_DRAFT_DELETION')
  }
  return drafts.map(row => row.id)
}

export async function saveLegacyDraft(draft: CloudDraft | null, payload: DraftPayload, client: Client = apiClient) {
  const result = record(await client.put<unknown>(endpoint, { ...payload, expectedVersion: draft?.version ?? null,
    ...(draft ? { expectedDraftId: draft.id } : {}) }, { authenticated: true }))
  if (result?.ok !== true) throw new Error('INVALID_DRAFT_SAVE_RECEIPT')
  const saved = readCloudDraft(result.draft)
  if (draft && draft.id !== saved.id) throw new Error('INVALID_DRAFT_IDENTITY')
  return saved
}

export async function publishOwnerDraft(input: { createKey: string; draft: DraftIdentity | CloudDraft; protocol: 'v2' | 'legacy'; payload: DraftCreatePayload }, client: Client = apiClient): Promise<DraftPublishReceipt> {
  const { createKey, draft } = input
  if (!createKeyPattern.test(createKey) || !isVersion(draft.version) || !(input.protocol === 'v2' ? draftIdPattern : /^[a-z0-9]{1,64}$/i).test(draft.id)) throw new Error('INVALID_DRAFT_SUBMISSION')
  const headers: Record<string, string> = {
    'X-Post-Create-Key': createKey, 'X-Post-Draft-Id': draft.id, 'X-Post-Draft-Version': String(draft.version),
  }
  if (input.protocol === 'v2') Object.assign(headers, versionHeader)
  else {
    if (!('updatedAt' in draft) || !isoUtc(draft.updatedAt)) throw new Error('INVALID_DRAFT_SUBMISSION')
    headers['X-Post-Draft-Updated-At'] = draft.updatedAt
  }
  const raw = record(await client.post<unknown>('/api/posts', input.payload, { authenticated: true, headers }))
  const post = record(raw?.post)
  if (!raw || !post || typeof post.id !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(post.id) ||
    (raw.videoProcessingStatus !== undefined && raw.videoProcessingStatus !== 'PROCESSING' && raw.videoProcessingStatus !== 'FAILED')) {
    throw new Error('UNCONFIRMED_DRAFT_PUBLICATION')
  }
  return { post: { id: post.id },
    publicationStatus: typeof raw.publicationStatus === 'string' ? raw.publicationStatus : undefined,
    videoProcessingStatus: raw.videoProcessingStatus,
    message: typeof raw.message === 'string' ? raw.message : undefined }
}
