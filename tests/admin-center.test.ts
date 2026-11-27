import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { adminDirectorySearchPath } from '@/src/api/admin-center'

test('descending UID sort is scoped to the native user directory', () => {
  const path = adminDirectorySearchPath('users', 'UID-21', 2, true)
  assert.ok(path?.includes('sort=uid_desc'))
  assert.ok(!adminDirectorySearchPath('admins', 'UID-21', 2, true)?.includes('sort='))
  assert.equal(adminDirectorySearchPath('users', ' ', 1, true), null)
})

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

test('EasMusic Admin entry has the correct label and stays disabled until supported', () => {
  const home = readFileSync('app/admin.tsx', 'utf8')
  const module = readFileSync('app/admin/module/[module].tsx', 'utf8')
  assert.match(home, /EasMusic 管理/)
  assert.match(home, /暂未开放/)
  assert.match(home, /disabled=\{!module\.available \|\| module\.id === 'easmusic-dog'\}/)
  assert.match(module, /title: 'EasMusic 管理'/)
  assert.doesNotMatch(home + module, /EasMusic 狗管理|狗管理/)
})
