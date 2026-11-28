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
    const local = url.origin === site && (raw.startsWith('/') && !raw.startsWith('//') || raw.startsWith(site + '/'))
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
