import { postMediaCover, protectedPostCover, staticPostCover } from './post-cover'

export type ProfileTabId = 'works' | 'collections'
export type ProfileWorkTypeId = 'posts' | 'salon' | 'beethoven'
export type ProfilePostSectionId = 'published' | 'groups' | 'favorites' | 'history'
export type ProfileCollectionId = 'badges' | 'prescriptions'
export type ProfileContentId = Exclude<ProfilePostSectionId, 'groups'> | 'drafts' | ProfileCollectionId | 'salon' | 'beethoven'

export type ProfileCollectionDefinition = {
  id: ProfileCollectionId
  label: string
  visibility: 'owner-only' | 'authorized-public'
  presentation: 'post-grid' | 'badge-grid' | 'prescription-grid'
  dataSource: 'profile-favorites' | 'badge-collection' | 'prescription-history'
}

export type ProfileRelationState = 'SELF' | 'NONE' | 'FOLLOWING' | 'FOLLOWED_BY' | 'MUTUAL' | 'BLOCKED'

export type ProfileRelationPresentation = {
  primaryLabel: string | null
  canMessage: boolean
}

export type ProfileWallTile = {
  postId: string
  title?: string
  uri: string
  coverCandidates?: string[]
  isMultiImage: boolean
  isVideo: boolean
  aspectRatio: number
  isPinned?: boolean
  isFeatured?: boolean
}

export type ProfileBadgeTile = {
  id: string
  name: string
  imageUrl: string | null
}

const SELF_TABS: readonly ProfileTabId[] = ['works', 'collections']
const OTHER_TABS: readonly ProfileTabId[] = ['works', 'collections']
const RELATION_STATES = new Set<ProfileRelationState>(['SELF', 'NONE', 'FOLLOWING', 'FOLLOWED_BY', 'MUTUAL', 'BLOCKED'])

export const PROFILE_COLLECTION_REGISTRY: readonly ProfileCollectionDefinition[] = [
  { id: 'badges', label: '勋章', visibility: 'authorized-public', presentation: 'badge-grid', dataSource: 'badge-collection' },
  { id: 'prescriptions', label: '处方', visibility: 'owner-only', presentation: 'prescription-grid', dataSource: 'prescription-history' },
]

export const PROFILE_POST_SECTIONS: readonly { id: Exclude<ProfilePostSectionId, 'published'>; label: string; visibility: 'owner-only' }[] = [
  { id: 'groups', label: '合集', visibility: 'owner-only' },
  { id: 'favorites', label: '收藏', visibility: 'owner-only' },
  { id: 'history', label: '浏览历史', visibility: 'owner-only' },
]

export const PROFILE_WORK_TYPES: readonly { id: ProfileWorkTypeId; label: string }[] = [
  { id: 'posts', label: '帖子' },
  { id: 'salon', label: '沙龙' },
  { id: 'beethoven', label: '贝多芬与我' },
]

export function profilePagerIndex(tab: ProfileTabId): 0 | 1 {
  return tab === 'works' ? 0 : 1
}

export function profilePagerTab(index: number): ProfileTabId {
  return index >= 0.5 ? 'collections' : 'works'
}

export function profileTabs(isSelf: boolean): readonly ProfileTabId[] {
  return isSelf ? SELF_TABS : OTHER_TABS
}

export function profileCollectionSections(isSelf: boolean, publicBadgesAvailable = false): readonly ProfileCollectionDefinition[] {
  return PROFILE_COLLECTION_REGISTRY.filter((section) => isSelf || (section.id === 'badges' && section.visibility === 'authorized-public' && publicBadgesAvailable))
}

export function profileWallColumnCount(availableWidth: number): 3 | 4 {
  return Number.isFinite(availableWidth) && availableWidth >= 600 ? 4 : 3
}

export function profileGridRows<T>(items: readonly T[], columns: 3 | 4): T[][] {
  const rows: T[][] = []
  for (let index = 0; index < items.length; index += columns) rows.push(items.slice(index, index + columns))
  return rows
}

export function profileWallRowAspectRatio(items: readonly Pick<ProfileWallTile, 'aspectRatio'>[]): number {
  if (!items.length) return 0.88
  const average = items.reduce((sum, item) => sum + item.aspectRatio, 0) / items.length
  return Math.min(1.15, Math.max(0.76, average))
}

export function resolveProfileInternalId(record: unknown, fallbackId?: string | null): string {
  if (isRecord(record)) {
    const nested = isRecord(record.profile) ? record.profile : isRecord(record.Profile) ? record.Profile : null
    const id = typeof record.id === 'string' ? record.id.trim() : typeof nested?.id === 'string' ? nested.id.trim() : ''
    if (id) return id
  }
  return typeof fallbackId === 'string' ? fallbackId.trim() : ''
}

export function profileHeroHeight(width: number, hasCover: boolean): number {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 360
  const minimum = hasCover ? 250 : 208
  const maximum = hasCover ? 300 : 236
  const ratio = hasCover ? 0.74 : 0.61
  return Math.min(maximum, Math.max(minimum, Math.round(safeWidth * ratio)))
}

export type ProfileLoadFailureKind = 'unauthorized' | 'not-found' | 'network' | 'server' | 'invalid-profile' | 'unknown'

export function classifyProfileLoadFailure(status: number | null, code: string | null): ProfileLoadFailureKind {
  if (code === 'INVALID_PROFILE') return 'invalid-profile'
  if (status === 401) return 'unauthorized'
  if (status === 404) return 'not-found'
  if (status === 0 || status === null) return 'network'
  if (status >= 500) return 'server'
  return 'unknown'
}

export function profileRelationPresentation(state: ProfileRelationState): ProfileRelationPresentation {
  switch (state) {
    case 'SELF':
    case 'BLOCKED':
      return { primaryLabel: null, canMessage: false }
    case 'NONE':
      return { primaryLabel: '+ 关注', canMessage: false }
    case 'FOLLOWING':
      return { primaryLabel: '已关注', canMessage: false }
    case 'FOLLOWED_BY':
      return { primaryLabel: '回关', canMessage: false }
    case 'MUTUAL':
      return { primaryLabel: '互相关注', canMessage: false }
  }
}

export function profileRelationStateFromResponse(value: unknown): ProfileRelationState | null {
  if (!isRecord(value)) return null
  const relationship = isRecord(value.relationship) ? value.relationship : value
  if (relationship.blocked === true) return 'BLOCKED'
  if (typeof relationship.state === 'string' && RELATION_STATES.has(relationship.state as ProfileRelationState)) {
    return relationship.state as ProfileRelationState
  }
  const hasViewerState = typeof relationship.viewerFollowsTarget === 'boolean'
  const hasTargetState = typeof relationship.targetFollowsViewer === 'boolean'
  if (!hasViewerState && !hasTargetState) return null
  const viewerFollowsTarget = relationship.viewerFollowsTarget === true
  const targetFollowsViewer = relationship.targetFollowsViewer === true
  if (viewerFollowsTarget && targetFollowsViewer) return 'MUTUAL'
  if (viewerFollowsTarget) return 'FOLLOWING'
  if (targetFollowsViewer) return 'FOLLOWED_BY'
  return 'NONE'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validRatio(width: unknown, height: unknown): number {
  if (typeof width === 'number' && Number.isFinite(width) && width > 0 && typeof height === 'number' && Number.isFinite(height) && height > 0) {
    return Math.min(1.6, Math.max(0.62, width / height))
  }
  return 0.88
}

export function profileTileFromPost(postId: string, postValue: unknown): ProfileWallTile | null {
  if (!isRecord(postValue)) return null
  const media = Array.isArray(postValue.media) ? postValue.media.filter(isRecord) : []
  const first = media[0]
  if (first) {
    const { candidates, isVideo } = postMediaCover(first)
    const uriValue = candidates[0]
    if (typeof uriValue === 'string' && uriValue.trim()) {
      return {
        postId,
        uri: uriValue.trim(),
        ...(candidates.length > 1 ? { coverCandidates: candidates } : {}),
        isMultiImage: media.length > 1,
        isVideo,
        aspectRatio: validRatio(first.width, first.height),
        ...(postValue.isPinned === true ? { isPinned: true } : {}),
        ...(postValue.isFeatured === true ? { isFeatured: true } : {}),
      }
    }
  }
  // Text-only posts use the generated media-card asset returned in `media`.
  // Never turn post copy into a tiny text tile when that asset is absent.
  return null
}

export function profileTileFromSalonItem(itemValue: unknown): ProfileWallTile | null {
  if (!isRecord(itemValue) || typeof itemValue.id !== 'string' || !itemValue.id.trim()) return null
  const media = Array.isArray(itemValue.media) ? itemValue.media.filter(isRecord) : []
  const first = media[0]
  if (!first) return null
  const uri = [first.thumbnailUrl, first.previewUrl].find((value) => typeof value === 'string' && value.trim())
  if (typeof uri !== 'string') return null
  return {
    postId: itemValue.id,
    ...(typeof itemValue.title === 'string' && itemValue.title.trim() ? { title: itemValue.title.trim() } : {}),
    uri: uri.trim(),
    isMultiImage: media.length > 1,
    isVideo: false,
    aspectRatio: validRatio(first.width, first.height),
  }
}

export function profileTileFromModuleItem(itemValue: unknown, module: 'posts' | 'favorites'): { postId: string } | null {
  if (!isRecord(itemValue)) return null
  const postValue = module === 'favorites' ? itemValue.post : itemValue
  if (!isRecord(postValue) || typeof postValue.id !== 'string' || !postValue.id) return null
  return { postId: postValue.id }
}

/** Use the already-authorized profile-module cover DTO. It is not a video URL,
 * and never materializes a protected cover without the usual request headers. */
export function profileTileFromModuleCover(itemValue: unknown, module: 'posts' | 'favorites'): ProfileWallTile | null {
  const target = profileTileFromModuleItem(itemValue, module)
  if (!target || !isRecord(itemValue)) return null
  const post = module === 'favorites' ? itemValue.post : itemValue
  if (!isRecord(post)) return null
  const media = Array.isArray(post.media) ? post.media.filter(isRecord) : []
  const first = media[0]
  if (!first) return null
  const primary = staticPostCover(first.coverUrl)
  if (!primary) return null
  const protectedIdentity = protectedPostCover(primary)
  const candidates = [...new Set([primary, ...(Array.isArray(first.coverCandidates) ? first.coverCandidates : [])].map(staticPostCover).filter((url): url is string => {
    if (!url) return false
    if (!protectedIdentity) return !protectedPostCover(url)
    const candidate = protectedPostCover(url)
    return Boolean(candidate && candidate.kind === protectedIdentity.kind && candidate.id === protectedIdentity.id)
  }))]
  if (!candidates.length) return null
  return {
    postId: target.postId, uri: candidates[0], ...(candidates.length > 1 ? { coverCandidates: candidates } : {}),
    isMultiImage: typeof post.mediaCount === 'number' ? post.mediaCount > 1 : media.length > 1,
    isVideo: String(first.type || '').toUpperCase() === 'VIDEO' || protectedIdentity?.kind === 'post-video',
    aspectRatio: validRatio(first.width, first.height),
    ...((post.isPinned === true || post.isProfilePinned === true) ? { isPinned: true } : {}),
    ...(post.isFeatured === true ? { isFeatured: true } : {}),
  }
}

function badgeIsObtained(badge: Record<string, unknown>): boolean {
  if (badge.status === undefined && badge.ownershipStatus === undefined) return true
  return badge.status === 'OBTAINED' || badge.ownershipStatus === 'ACTIVE'
}

export function profileBadgesFromCollection(items: unknown[], isSelf: boolean): ProfileBadgeTile[] {
  return items.flatMap((itemValue) => {
    if (!isRecord(itemValue)) return []
    const visibility = typeof itemValue.visibility === 'string' ? itemValue.visibility.toUpperCase() : null
    if (!badgeIsObtained(itemValue)) return []
    if (!isSelf && (itemValue.isHidden === true || visibility !== 'PUBLIC')) return []
    if (typeof itemValue.name !== 'string' || !itemValue.name.trim()) return []
    const id = typeof itemValue.id === 'string' ? itemValue.id : itemValue.name
    const imageUrl = typeof itemValue.imageUrl === 'string'
      ? itemValue.imageUrl
      : typeof itemValue.iconUrl === 'string' ? itemValue.iconUrl : null
    return [{ id, name: itemValue.name.trim(), imageUrl }]
  })
}
