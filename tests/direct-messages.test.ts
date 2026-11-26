import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('Active private-message entry and Contacts open real authenticated conversation routes', () => {
  const active = source('src/components/ActiveSyndromeOverlay.tsx')
  const contacts = source('src/components/active/ActiveContactsPanel.tsx')
  assert.match(active, /<ActiveMessagesPanel active=\{activeTab === 'chat'\} \/>/)
  assert.match(contacts, /directMessagesApi\.openForUid\(friend\.uid\)/)
  assert.match(contacts, /pathname: '\/messages\/\[conversationId\]'/)
  assert.match(contacts, /error\.code === 'MUTUAL_FOLLOW_REQUIRED'/)
  assert.match(contacts, /router\.push\(route\)/)
})

test('Typed DM adapter reuses the existing protected server contracts and server-owned cursors', () => {
  const api = source('src/api/direct-messages.ts')
  assert.match(api, /'\/api\/direct-conversations'/)
  assert.match(api, /`\/api\/direct-conversations\/\$\{encodeURIComponent\(conversationId\)\}\/messages/)
  assert.match(api, /`\/api\/direct-conversations\/\$\{encodeURIComponent\(conversationId\)\}\/read`/)
  assert.match(api, /params\.set\('before', before\)/)
  assert.match(api, /authenticated: true/)
  assert.doesNotMatch(api, /\bany\b/)
})

test('Conversation list refreshes on return and presents server unread count without fake conversations', () => {
  const list = source('src/components/active/ActiveMessagesPanel.tsx')
  const route = source('app/messages/index.tsx')
  assert.match(route, /<ActiveMessagesPanel active \/>/)
  assert.match(list, /directMessagesApi\.list\(\)/)
  assert.match(list, /item\.unreadCount/)
  assert.match(list, /暂无会话/)
  assert.match(list, /load\(true\)/)
})

test('Message detail loads real messages, marks the server read cursor, pages older messages, and preserves draft on failure', () => {
  const detail = source('app/messages/[conversationId].tsx')
  assert.match(detail, /directMessagesApi\.messages\(conversationId\)/)
  assert.match(detail, /directMessagesApi\.markRead\(conversationId, latest\.id\)/)
  assert.match(detail, /directMessagesApi\.messages\(conversationId, cursor\)/)
  assert.match(detail, /directMessagesApi\.sendText\(conversationId, content, Crypto\.randomUUID\(\)\)/)
  assert.match(detail, /setDraft\(''\)/)
  assert.ok(detail.indexOf('await directMessagesApi.sendText') < detail.indexOf("setDraft('')"))
  assert.match(detail, /互相关注后才能发送私信/)
  assert.match(detail, /router\.back\(\)/)
})
