import type { Phase4Board } from '@/src/types/phase4'

export function isAnnouncementBoard(board: Pick<Phase4Board, 'slug' | 'isAnnouncement'>) {
  return board.isAnnouncement === true || board.slug.trim().toLocaleLowerCase() === 'announcements'
}

export function getNewPostBoards(boards: readonly Phase4Board[], canCreateAnnouncement: boolean) {
  return boards.filter((board) => board.isActive !== false && (canCreateAnnouncement || !isAnnouncementBoard(board)))
}

export function getInitialNewPostBoardId(draftBoardId: string | null | undefined, availableBoards: readonly Phase4Board[]) {
  if (draftBoardId && availableBoards.some((board) => board.id === draftBoardId)) return draftBoardId
  return availableBoards[0]?.id || ''
}
