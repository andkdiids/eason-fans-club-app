export type PostDetailRoute = {
  pathname: '/post/[postId]'
  params: { postId: string; authorUid?: string }
}

export function postDetailRoute(postId: string, authorUid?: number | null): PostDetailRoute {
  const params: PostDetailRoute['params'] = { postId }
  if (typeof authorUid === 'number' && Number.isSafeInteger(authorUid) && authorUid > 0) params.authorUid = String(authorUid)
  return { pathname: '/post/[postId]', params }
}

export function publicAuthorUidFromRoute(value?: string | string[]): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !/^\d{1,15}$/.test(raw)) return undefined
  const uid = Number(raw)
  return Number.isSafeInteger(uid) && uid > 0 ? uid : undefined
}
