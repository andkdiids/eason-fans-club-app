import assert from 'node:assert/strict'
import test from 'node:test'
import { getInitialNewPostBoardId, getNewPostBoards, isAnnouncementBoard } from '../src/lib/post-board-access'
import type { Phase4Board } from '../src/types/phase4'

const boards: Phase4Board[] = [
  { id: 'announce', name: '公告区', slug: 'announcements', isActive: true },
  { id: 'general', name: '吹水', slug: 'general', isActive: true },
  { id: 'disabled', name: '已停用', slug: 'disabled', isActive: false },
]

test('announcement board is identified by canonical slug even when the optional flag is absent', () => {
  assert.equal(isAnnouncementBoard(boards[0]), true)
  assert.equal(isAnnouncementBoard({ slug: 'old-board', isAnnouncement: true }), true)
  assert.equal(isAnnouncementBoard(boards[1]), false)
})

test('ordinary users cannot list or default to announcement and stale draft boards fall back safely', () => {
  const available = getNewPostBoards(boards, false)
  assert.deepEqual(available.map((board) => board.id), ['general'])
  assert.equal(getInitialNewPostBoardId('announce', available), 'general')
  assert.equal(getInitialNewPostBoardId('deleted-board', available), 'general')
})

test('server-authorized publishers may choose announcement while inactive boards remain hidden', () => {
  const available = getNewPostBoards(boards, true)
  assert.deepEqual(available.map((board) => board.id), ['announce', 'general'])
  assert.equal(getInitialNewPostBoardId('announce', available), 'announce')
})
