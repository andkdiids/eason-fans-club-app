const drafts = new Map<string, string>()

export function getReplyDraft(postId: string) {
  return drafts.get(postId) || ''
}

export function setReplyDraft(postId: string, content: string) {
  if (!content) {
    drafts.delete(postId)
    return
  }
  drafts.set(postId, content)
}

export function clearReplyDraft(postId: string) {
  drafts.delete(postId)
}
