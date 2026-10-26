import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')
const api = read('src/api/admin-workbench.ts')
const angelGift = read('app/admin/angel-gift.tsx')
const actionSheet = read('src/components/admin/AdminRecordActionSheet.tsx')
const moduleScreen = read('app/admin/module/[module].tsx')

test('Mobile Admin workbench calls the existing authenticated Server endpoints', () => {
  assert.match(api, /authenticated: true/)
  assert.match(api, /updateUserStatus:.*'ban' \| 'unban'/)
  assert.match(api, /\/api\/admin\/angel-gift\/campaigns/)
  assert.match(api, /\/api\/admin\/angel-gift\/draws/)
  assert.match(api, /\/api\/admin\/angel-gift\/badges/)
  assert.match(api, /\/api\/admin\/angel-gift\/prizes/)
  assert.match(api, /collection-reward\/preview/)
  assert.match(api, /collection-reward\/execute/)
})

test('Angel Gift native admin is gated and confirms every configuration mutation', () => {
  assert.match(angelGift, /useNativeAdminAccess/)
  assert.match(angelGift, /access === 'allowed'/)
  assert.match(angelGift, /Alert\.alert\(title, message/)
  assert.match(angelGift, /confirmMutate\('确认保存主题'/)
  assert.match(angelGift, /confirmMutate\('确认加入奖池'/)
  assert.match(angelGift, /confirmMutate\('确认保存奖池配置'/)
  assert.match(angelGift, /confirmMutate\('确认历史奖励补发'/)
  assert.match(angelGift, /已生成历史全收集奖励预览；尚未发放/)
  assert.match(angelGift, /loadDraws\(drawPage \+ 1\)/)
})

test('Admin mutation sheets expose explicit submitting and destructive states', () => {
  assert.match(actionSheet, /disabled=\{disabled \|\| busy\}/)
  assert.match(actionSheet, /busy \? '处理中…'/)
  assert.match(moduleScreen, /actionBusyRef\.current\) return/)
  assert.match(moduleScreen, /'user-ban': \['确认封禁账号'/)
  assert.match(moduleScreen, /style: \['user-ban','admin-remove','refund','verify-redeem','lyric-delete','badge-revoke','changelog-delete'\]\.includes\(action\) \? 'destructive'/)
})
