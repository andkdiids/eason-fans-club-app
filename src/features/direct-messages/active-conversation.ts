/**
 * Which conversation the reader is looking at right now.
 *
 * Kept outside React because the foreground notification handler is registered
 * once at module scope. A message for the conversation already on screen must
 * not also produce a heads-up banner.
 */

let activeConversationId: string | null = null

export function setActiveConversationId(conversationId: string | null) {
  activeConversationId = conversationId
}

export function getActiveConversationId() {
  return activeConversationId
}

export function conversationIdFromLink(link: unknown): string | null {
  if (typeof link !== 'string') return null
  const match = /^\/messages\/([A-Za-z0-9_-]{1,120})$/.exec(link)
  return match ? match[1] : null
}

export function shouldSuppressForegroundBanner(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const payload = data as { type?: unknown; link?: unknown }
  if (payload.type !== 'MESSAGE') return false
  const active = activeConversationId
  if (!active) return false
  return conversationIdFromLink(payload.link) === active
}
