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
  assert.match(api, /new URLSearchParams\(\{ after \}\)/)
  assert.match(api, /authenticated: true/)
  assert.doesNotMatch(api, /\bany\b/)
})

test('Conversation list reads the shared live store and still shows server unread counts', () => {
  const list = source('src/components/active/ActiveMessagesPanel.tsx')
  const route = source('app/messages/index.tsx')
  assert.match(route, /<ActiveMessagesPanel active \/>/)
  assert.match(list, /useDirectMessages\(\)/)
  assert.match(list, /refreshConversations\(\{ silent: hasItems \}\)/)
  assert.match(list, /item\.unreadCount/)
  assert.match(list, /暂无会话/)
  assert.match(list, /onRefresh=\{\(\) => void refreshConversations\(\)\}/)
})

test('Message detail reads the shared thread, sends optimistically and can retry without duplicating', () => {
  const detail = source('app/messages/[conversationId].tsx')
  assert.match(detail, /threadFor\(conversationId\)/)
  assert.match(detail, /openConversation\(conversationId\)/)
  assert.match(detail, /closeConversation\(conversationId\)/)
  assert.match(detail, /sendMessage\(conversationId, content\)/)
  assert.match(detail, /retryMessage\(conversationId, message\.localId\)/)
  assert.match(detail, /loadOlder\(conversationId\)/)
  assert.match(detail, /发送失败，点击重试/)
  assert.match(detail, /setSendError\(errorCopy\(error\)\)/)
  assert.match(detail, /router\.back\(\)/)
})
