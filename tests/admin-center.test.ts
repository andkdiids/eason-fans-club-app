import assert from 'node:assert/strict'
import test from 'node:test'
import { adminDirectorySearchPath } from '@/src/api/admin-center'

test('user and administrator directories make no request for an empty query', () => {
  assert.equal(adminDirectorySearchPath('admins', ''), null)
  assert.equal(adminDirectorySearchPath('admins', '   '), null)
  assert.equal(adminDirectorySearchPath('users', ''), null)
})

test('directory search is encoded and always bounded to a page of twenty', () => {
  const admins = new URL(adminDirectorySearchPath('admins', '小 明', 3) || '', 'https://ecfc.fans')
  assert.equal(admins.pathname, '/api/admin/admins')
  assert.equal(admins.searchParams.get('q'), '小 明')
  assert.equal(admins.searchParams.get('page'), '3')
  assert.equal(admins.searchParams.get('pageSize'), '20')

  const users = new URL(adminDirectorySearchPath('users', 'UID-21', 2) || '', 'https://ecfc.fans')
  assert.equal(users.pathname, '/api/admin/users')
  assert.equal(users.searchParams.get('q'), 'UID-21')
  assert.equal(users.searchParams.get('limit'), '20')
  assert.equal(users.searchParams.get('client'), 'mobile')
})
