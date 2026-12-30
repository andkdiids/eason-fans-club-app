import { ApiError, apiClient } from '@/src/api/client'
import type { ApiClient } from '@/src/api/client'

export type StickerStoreSort = 'hot' | 'new' | 'official'

export type StickerStorePack = {
  id: string
  name: string
  description: string | null
  coverUrl: string | null
  iconUrl: string | null
  type: 'STATIC' | 'GIF'
  category: string | null
  isOfficial: boolean
  creator: { id: string; nickname: string; uid: number } | null
  stickerCount: number
  downloadCount: number
  addedByCount: number
  added: boolean
  createdAt: string
}

export type StickerPreview = { id: string; name: string; url: string; type: 'STATIC' | 'GIF'; packId: string }
export type StickerPackDetail = StickerStorePack & { copyright: string | null; stickers: StickerPreview[] }
export type StickerLibraryPack = { id: string; name: string; coverUrl: string | null; iconUrl: string | null; type: 'STATIC' | 'GIF'; stickerCount: number }

type RecordValue = Record<string, unknown>

function asRecord(value: unknown): RecordValue | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : null
}

function contractError() {
  return new ApiError(502, 'STICKER_STORE_INVALID_RESPONSE', '表情包数据暂时无法读取，请稍后重试')
}

function normalizePack(value: unknown): StickerStorePack {
  const row = asRecord(value)
  if (!row || typeof row.id !== 'string' || typeof row.name !== 'string') throw contractError()
  const creatorRow = asRecord(row.creator)
  return {
    id: row.id,
    name: row.name,
    description: typeof row.description === 'string' ? row.description : null,
    coverUrl: typeof row.coverUrl === 'string' ? row.coverUrl : null,
    iconUrl: typeof row.iconUrl === 'string' ? row.iconUrl : null,
    type: row.type === 'GIF' ? 'GIF' : 'STATIC',
    category: typeof row.category === 'string' ? row.category : null,
    isOfficial: row.isOfficial === true,
    creator: creatorRow && typeof creatorRow.id === 'string' && typeof creatorRow.nickname === 'string' && typeof creatorRow.uid === 'number'
      ? { id: creatorRow.id, nickname: creatorRow.nickname, uid: creatorRow.uid }
      : null,
    stickerCount: typeof row.stickerCount === 'number' ? row.stickerCount : 0,
    downloadCount: typeof row.downloadCount === 'number' ? row.downloadCount : 0,
    addedByCount: typeof row.addedByCount === 'number' ? row.addedByCount : 0,
    added: row.added === true,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
  }
}

function successRecord(payload: unknown): RecordValue {
  const value = asRecord(payload)
  if (!value || value.success !== true) throw contractError()
  return value
}

export type OwnedStickerPicker = { packs: StickerLibraryPack[]; stickersByPack: Record<string, StickerPreview[]>; systemEmojis: string[] }

/** The picker returns only added, currently usable packs; ignore public search/recent results. */
export function normalizeOwnedStickerPicker(payload: unknown): OwnedStickerPicker {
  const value = successRecord(payload)
  if (!Array.isArray(value.packs)) throw contractError()
  const raw = asRecord(value.stickersByPack) || {}
  const packs: StickerLibraryPack[] = []
  const stickersByPack: Record<string, StickerPreview[]> = Object.create(null)
  for (const pack of value.packs) {
    const row = asRecord(pack)
    if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' || Object.hasOwn(stickersByPack, row.id)) continue
    const items = Array.isArray(raw[row.id]) ? raw[row.id] as unknown[] : []
    const seen = new Set<string>()
    const normalized: StickerPreview[] = []
    for (const candidate of items) {
      const sticker = asRecord(candidate)
      if (!sticker || typeof sticker.id !== 'string' || typeof sticker.url !== 'string' || !sticker.url || sticker.packId !== row.id || seen.has(sticker.id)) continue
      seen.add(sticker.id)
      normalized.push({ id: sticker.id, url: sticker.url, name: typeof sticker.name === 'string' && sticker.name ? sticker.name : '表情', type: sticker.type === 'GIF' ? 'GIF' : 'STATIC', packId: row.id })
    }
    stickersByPack[row.id] = normalized
    packs.push({ id: row.id, name: row.name, coverUrl: typeof row.coverUrl === 'string' ? row.coverUrl : null, iconUrl: typeof row.iconUrl === 'string' ? row.iconUrl : null, type: row.type === 'GIF' ? 'GIF' : 'STATIC', stickerCount: normalized.length })
  }
  const systemEmojis = Array.isArray(value.systemEmojis) ? [...new Set(value.systemEmojis.filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 32))] : []
  return { packs, stickersByPack, systemEmojis }
}

export const stickersApi = {
  picker: (client: ApiClient = apiClient) => client.get<OwnedStickerPicker>('/api/stickers/center?mode=picker', { authenticated: true }, normalizeOwnedStickerPicker),
  list: async (options: { sort?: StickerStoreSort; category?: string | null; page?: number; pageSize?: number } = {}, client: ApiClient = apiClient) => {
    const query = new URLSearchParams({ sort: options.sort || 'hot', page: String(options.page || 1), pageSize: String(options.pageSize || 24), withCategories: '1' })
    if (options.category) query.set('category', options.category)
    return client.get<{ packs: StickerStorePack[]; total: number; page: number; pageSize: number; categories: string[] }>(
      `/api/stickers/store?${query.toString()}`,
      { authenticated: true },
      (payload) => {
        const value = successRecord(payload)
        if (!Array.isArray(value.packs) || typeof value.total !== 'number') throw contractError()
        return {
          packs: value.packs.map(normalizePack),
          total: value.total,
          page: typeof value.page === 'number' ? value.page : 1,
          pageSize: typeof value.pageSize === 'number' ? value.pageSize : 24,
          categories: Array.isArray(value.categories) ? value.categories.filter((item): item is string => typeof item === 'string') : [],
        }
      },
    )
  },
  detail: async (packId: string, client: ApiClient = apiClient) => client.get<{ pack: StickerPackDetail }>(
    `/api/stickers/store/${encodeURIComponent(packId)}`,
    { authenticated: true },
    (payload) => {
      const value = successRecord(payload)
      const pack = normalizePack(value.pack)
      const detail = asRecord(value.pack)
      if (!detail || !Array.isArray(detail.stickers)) throw contractError()
      const stickers = detail.stickers.flatMap((item) => {
        const row = asRecord(item)
        if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.url !== 'string' || typeof row.packId !== 'string') return []
        return [{ id: row.id, name: row.name, url: row.url, type: row.type === 'GIF' ? 'GIF' as const : 'STATIC' as const, packId: row.packId }]
      })
      return { pack: { ...pack, copyright: typeof detail.copyright === 'string' ? detail.copyright : null, stickers } }
    },
  ),
  library: async (client: ApiClient = apiClient) => client.get<{ packs: StickerLibraryPack[] }>(
    '/api/stickers/center?mode=picker',
    { authenticated: true },
    (payload) => {
      const value = successRecord(payload)
      const rawCounts = asRecord(value.stickersByPack) || {}
      if (!Array.isArray(value.packs)) throw contractError()
      const packs = value.packs.flatMap((item) => {
        const row = asRecord(item)
        if (!row || typeof row.id !== 'string' || typeof row.name !== 'string') return []
        return [{ id: row.id, name: row.name, coverUrl: typeof row.coverUrl === 'string' ? row.coverUrl : null, iconUrl: typeof row.iconUrl === 'string' ? row.iconUrl : null, type: row.type === 'GIF' ? 'GIF' as const : 'STATIC' as const, stickerCount: Array.isArray(rawCounts[row.id]) ? (rawCounts[row.id] as unknown[]).length : 0 }]
      })
      return { packs }
    },
  ),
  add: async (packId: string, client: ApiClient = apiClient) => client.post<{ added: boolean }>(
    `/api/stickers/store/${encodeURIComponent(packId)}/add`,
    {},
    { authenticated: true },
    (payload) => {
      const value = successRecord(payload)
      if (value.added !== true) throw contractError()
      return { added: true }
    },
  ),
  remove: async (packId: string, client: ApiClient = apiClient) => client.request<{ removed: boolean }>(
    `/api/stickers/store/${encodeURIComponent(packId)}/add`,
    { method: 'DELETE', authenticated: true },
    (payload) => {
      const value = successRecord(payload)
      return { removed: value.removed === true }
    },
  ),
}
