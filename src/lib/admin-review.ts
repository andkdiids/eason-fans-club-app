import { ApiError } from '@/src/api/client'
import { resolveMediaUrl } from '@/src/lib/media-url'
import { isRichTextContent } from '@/src/lib/rich-content-editor'
import type { RichTextContent } from '@/src/types/post'

export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type PostManagementStatus = ReviewStatus | 'VIOLATION' | 'ALL'
export type ReviewDecision = 'APPROVE' | 'REJECT'
export type ReviewSourceType = 'POST' | 'SALON' | 'CREATION' | 'STICKER' | 'CONCERT' | 'TODAY'

export type AdminReviewItem = {
  id: string
  sourceType: ReviewSourceType
  status: ReviewStatus | 'VIOLATION'
  publishedAt?: string
  contentType?: string
  editVersion?: string
  salonCategoryCode?: string
  salonCategoryEditable?: boolean
  reports?: { id: string; status: string; reason: string }[]
  title: string
  body: string
  richContent?: RichTextContent
  summary: string
  category: string | null
  createdAt: string
  rejectReason: string | null
  author: { name: string; uid: number | null; avatarUrl: string | null }
  media: { id: string; src: string; livePhoto?: boolean; videoUrl?: string | null }[]
  history?: { id: string; action: string; actorName: string; createdAt: string; reason: string | null }[]
}

export type AdminReviewPage = {
  items: AdminReviewItem[]
  targetItem: AdminReviewItem | null
  page: number
  total: number
  hasMore: boolean
  types?: { type: ReviewSourceType; label: string }[]
  counts: { pending: number; approved: number; rejected: number }
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function nonNegative(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
}

function status(value: unknown): ReviewStatus | null {
  return value === 'PENDING' || value === 'APPROVED' || value === 'REJECTED' ? value : null
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function parseItem(value: unknown): AdminReviewItem | null {
  const row = record(value)
  const author = record(row?.author)
  const itemStatus = row?.sourceType === 'POST' && row.status === 'VIOLATION' ? 'VIOLATION' : status(row?.status)
  const sourceType = row?.sourceType
  if (!['POST', 'SALON', 'CREATION', 'STICKER', 'CONCERT', 'TODAY'].includes(String(sourceType)) || typeof row?.sourceId !== 'string' || !row.sourceId || !itemStatus || !author) return null
  return {
    id: row.sourceId,
    sourceType: sourceType as ReviewSourceType,
    status: itemStatus,
    title: typeof row.title === 'string' ? row.title : '',
    body: typeof row.body === 'string' ? row.body : '',
    richContent: isRichTextContent(row.richContent) ? row.richContent : undefined,
    summary: typeof row.summary === 'string' ? row.summary : '',
    category: optionalText(row.category),
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
    rejectReason: optionalText(row.rejectReason),
    publishedAt: optionalText(row.publishedAt) ?? undefined,
    contentType: optionalText(row.contentType) ?? undefined,
    editVersion: optionalText(row.editVersion) ?? undefined,
    salonCategoryCode: optionalText(row.salonCategoryCode) ?? undefined,
    salonCategoryEditable: row.salonCategoryEditable === true,
    reports: Array.isArray(row.reports) ? row.reports.flatMap(entry => {
      const report = record(entry)
      return report && typeof report.id === 'string' && typeof report.status === 'string' && typeof report.reason === 'string'
        ? [{ id: report.id, status: report.status, reason: report.reason }] : []
    }) : undefined,
    author: {
      name: typeof author.name === 'string' ? author.name : 'E院用户',
      uid: typeof author.uid === 'number' ? author.uid : null,
      avatarUrl: resolveMediaUrl(optionalText(author.avatarUrl)),
    },
    media: Array.isArray(row.media) ? row.media.flatMap((entry) => {
      const image = record(entry)
      const src = resolveMediaUrl(optionalText(image?.src))
      const live = record(image?.livePhoto)
      return image && typeof image.id === 'string' && src ? [{
        id: image.id, src, livePhoto: Boolean(image.livePhoto || image.videoUrl), videoUrl: optionalText(live?.videoUrl) || optionalText(image.videoUrl),
      }] : []
    }) : [],
    history: Array.isArray(row.history) ? row.history.flatMap(entry => {
      const event = record(entry)
      if (!event || typeof event.id !== 'string' || typeof event.action !== 'string' || typeof event.createdAt !== 'string') return []
      return [{
        id: event.id, action: event.action, createdAt: event.createdAt,
        actorName: optionalText(event.actorName) ?? '管理员', reason: optionalText(event.rejectionReason),
      }]
    }) : undefined,
  }
}

export function normalizeAdminReviewPage(payload: unknown): AdminReviewPage {
  const root = record(payload)
  const types = root?.types
  if (!root || !Array.isArray(types) || types.length === 0) {
    throw new ApiError(403, 'FORBIDDEN', '当前账号没有内容审核权限')
  }
  if (!Array.isArray(root.items)) throw new ApiError(502, 'INVALID_REVIEW_RESPONSE', '审核列表格式无效')
  const counts = record(root.counts)
  return {
    items: root.items.flatMap((value) => { const item = parseItem(value); return item ? [item] : [] }),
    targetItem: parseItem(root.targetItem),
    page: Math.max(1, nonNegative(root.page)),
    total: nonNegative(root.total),
    hasMore: root.hasMore === true,
    types: types.flatMap(value => {
      const row = record(value)
      return row && ['POST', 'SALON', 'CREATION', 'STICKER', 'CONCERT', 'TODAY'].includes(String(row.type)) && typeof row.label === 'string'
        ? [{ type: row.type as ReviewSourceType, label: row.label }] : []
    }),
    counts: {
      pending: nonNegative(counts?.pending),
      approved: nonNegative(counts?.approved),
      rejected: nonNegative(counts?.rejected),
    },
  }
}

export function reviewPageAfterDecision(page: AdminReviewPage, sourceId: string, decision: ReviewDecision, sourceType?: ReviewSourceType): AdminReviewPage {
  const item = page.items.find((candidate) => candidate.id === sourceId && (!sourceType || candidate.sourceType === sourceType))
  if (!item || item.status !== 'PENDING') return page
  const destination = decision === 'APPROVE' ? 'approved' : 'rejected'
  return {
    ...page,
    items: page.items.filter((candidate) => candidate.id !== sourceId || (sourceType && candidate.sourceType !== sourceType)),
    total: Math.max(0, page.total - 1),
    counts: { ...page.counts, pending: Math.max(0, page.counts.pending - 1), [destination]: page.counts[destination] + 1 },
  }
}
