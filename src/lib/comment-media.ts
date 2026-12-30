// Web format: lib/content-images.ts and the reply DTO's separate stickerUrl.
const gateway = 'https://media.ecfc.fans/media'
const legacyCos = 'ecfc-1306412725.cos.ap-guangzhou.myqcloud.com'
const site = 'https://ecfc.fans'

export function commentMediaUrl(value?: string | null): string | null {
  const raw = value?.trim()
  if (!raw || raw.startsWith('//') || /[\\\u0000-\u0020\u007f]/.test(raw)) return null
  try {
    const url = new URL(raw, site)
    if (url.username || url.password || url.port) return null
    const local = (url.origin === site || url.origin === 'https://www.ecfc.fans') && (raw.startsWith('/') || /^https:\/\/(?:www\.)?ecfc\.fans\//i.test(raw))
    const proxy = local && /^\/cos(?:-files)?(?=\/)/.exec(url.pathname)
    if (proxy) return gateway + url.pathname.slice(proxy[0].length) + url.search
    if ((url.protocol === 'https:' || url.protocol === 'http:') && url.hostname === legacyCos) return gateway + url.pathname + url.search
    if (url.origin === 'https://media.ecfc.fans' && url.pathname.startsWith('/media/')) return url.href
    return null
  } catch {
    return null
  }
}

export type CommentPart = { type: 'text' | 'image'; value: string }

export function commentParts(content: string): CommentPart[] {
  const parts: CommentPart[] = []
  let cursor = 0
  let imageCount = 0
  // Match the Web marker grammar. Slice original text to preserve whitespace,
  // Unicode, and the position of valid media within mixed comments.
  for (const token of content.matchAll(/\n?\[\[content-image:([^\]]+)\]\]/g)) {
    if (token.index > cursor) parts.push({ type: 'text', value: content.slice(cursor, token.index) })
    const url = commentMediaUrl(token[1])
    if (url && imageCount < 9) {
      parts.push({ type: 'image', value: url })
      imageCount++
    }
    cursor = token.index + token[0].length
  }
  if (cursor < content.length) parts.push({ type: 'text', value: content.slice(cursor) })
  return parts
}

/** Only the upload pipeline's deterministic content-image family has a known
 * thumb-md sibling. Never rewrite signed/query URLs, original GIFs, or legacy
 * image paths. The original is always available as the bounded retry candidate. */
export function commentPreviewCandidates(value: string): string[] {
  const original = commentMediaUrl(value)
  if (!original) return []
  const parsed = new URL(original)
  if (!parsed.search && !parsed.hash && /^\/media\/content\/[^/]+\/[^/]+\/source\.webp$/i.test(parsed.pathname)) {
    const thumbnail = original.replace(/\/source\.webp$/i, '/thumb-md.webp')
    return [thumbnail, original]
  }
  return [original]
}

export function commentPreviewSize(width: number, sticker: boolean, source?: {width: number; height: number} | null) {
  const maxWidth = Math.min(sticker ? 64 : 152, Math.max(0, width))
  const maxHeight = sticker ? 64 : 132
  if (!source || !Number.isFinite(source.width) || !Number.isFinite(source.height) || source.width <= 0 || source.height <= 0) {
    return {width: Math.min(maxWidth, sticker ? 64 : 120), height: Math.min(maxHeight, maxWidth, sticker ? 64 : 84)}
  }
  const scale = Math.min(1, maxWidth / source.width, maxHeight / source.height)
  return {width: Math.max(1, source.width * scale), height: Math.max(1, source.height * scale)}
}
