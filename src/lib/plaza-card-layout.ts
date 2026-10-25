import type { PostSummary } from '@/src/types/post'

export const PLAZA_NORMAL_MEDIA_ASPECT_RATIO = 0.82
export const GENERATED_TEXT_CARD_WIDTH = 1080
export const GENERATED_TEXT_CARD_HEIGHT = 1317

/** Preserve the canonical Post fields independently while normalizing an API summary. */
export function normalizePlazaPost(post: PostSummary): PostSummary {
  return {
    ...post,
    title: typeof post.title === 'string' ? post.title : '',
    content: typeof post.content === 'string' ? post.content : '',
    contentPreview: typeof post.contentPreview === 'string' ? post.contentPreview : undefined,
  }
}

/** Keep the API's Post.title distinct from the real body preview. */
export function plazaTextCardCopy(post: { title?: string | null; contentPreview?: string | null; content?: string | null }) {
  const title = typeof post.title === 'string' ? post.title.trim() : ''
  const preview = typeof post.contentPreview === 'string' && post.contentPreview.trim()
    ? post.contentPreview.trim()
    : typeof post.content === 'string' ? post.content.trim() : ''
  return { title, body: preview && preview !== title ? preview : '' }
}

export function plazaTextContentAreaHeight(columnWidth: number) {
  return Math.max(1, columnWidth / PLAZA_NORMAL_MEDIA_ASPECT_RATIO)
}

export function plazaPostImageAspectRatio(post: {
  cover?: { url?: string; width?: number | null; height?: number | null } | null
  media?: { type?: string; width?: number | null; height?: number | null }[]
}) {
  const image = post.media?.find((media) => media.type === 'image')
  const width = post.cover?.width || image?.width
  const height = post.cover?.height || image?.height
  return width && height && width > 0 && height > 0 ? width / height : PLAZA_NORMAL_MEDIA_ASPECT_RATIO
}

export function isGeneratedTextCardMedia(input: {
  url?: string | null
  width?: number | null
  height?: number | null
}) {
  // Uploaded media URLs are server-generated and may no longer contain the
  // client's filename. Use the text-card export dimensions, not URL naming.
  return input.width === GENERATED_TEXT_CARD_WIDTH && input.height === GENERATED_TEXT_CARD_HEIGHT
}
