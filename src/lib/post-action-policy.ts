export type PostActionInput = {
  viewerId?: string | null
  authorId: string
  canEdit?: boolean
  canManagePosts?: boolean
}

export function postActionVisibility({ viewerId, authorId, canEdit, canManagePosts }: PostActionInput) {
  const isOwner = Boolean(viewerId && viewerId === authorId)
  const canManage = canManagePosts === true
  return {
    edit: canEdit === true,
    delete: isOwner || canManage,
    pin: canManage,
    feature: canManage,
  }
}

export function canDeleteReplyAction(authorId: string, viewerId?: string | null, canManageReplies = false): boolean {
  return Boolean((viewerId && authorId === viewerId) || canManageReplies === true)
}
