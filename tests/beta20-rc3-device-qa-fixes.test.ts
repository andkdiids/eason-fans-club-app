import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')

test('Angel Gift shows only registration fee and authoritative total draw count', () => {
  const screen = read('src/components/AngelGiftScreen.tsx')
  const stats = screen.match(/<View style=\{\[styles\.statsRow[\s\S]*?<\/View>/u)?.[0]
  assert.ok(stats, 'Angel Gift statistics row must exist')
  assert.equal((stats.match(/<Stat\b/gu) || []).length, 2)
  assert.match(stats, /<Stat label="挂号费" value=\{page\.user \? String\(page\.user\.balance\)/u)
  assert.match(stats, /<Stat label="累计抽取" value=\{page\.user \? String\(page\.user\.totalCount\)/u)
  assert.doesNotMatch(stats, /今日抽取/u)
  assert.doesNotMatch(screen, /单次 \{campaign\.drawCost\} 挂号费.*当前余额.*结果由服务器结算/u)
  assert.match(screen, /收藏每一枚属于你的星光/u)
})

test('Angel Gift and Pharmacy user copy does not expose server implementation details', () => {
  const sources = [
    'src/components/AngelGiftScreen.tsx',
    'src/components/AngelGiftPharmacyScreen.tsx',
    'src/components/angel-gift/AngelGiftReveal.tsx',
    'src/lib/angel-gift-error.ts',
  ].map(read).join('\n')
  assert.doesNotMatch(sources, /服务器/u)
})

test('Pharmacy recycle confirmation uses the in-app dialog and live count/reward', () => {
  const pharmacy = read('src/components/AngelGiftPharmacyScreen.tsx')
  assert.match(pharmacy, /confirmVisible && duplicate \? <Modal visible=\{confirmVisible\} transparent animationType="fade"/u)
  assert.match(pharmacy, />回收余药？<\/Text>/u)
  assert.match(pharmacy, /本次可回收 \{duplicate\.recyclableCount\} 枚余药，预计获得 \{duplicate\.recyclableReward\} 挂号费/u)
  assert.match(pharmacy, /确认后将按照当前回收规则完成兑换/u)
  assert.match(pharmacy, />取消<\/Text>/u)
  assert.match(pharmacy, />确认回收<\/Text>/u)
  assert.doesNotMatch(pharmacy, /Alert\.alert/u)
  assert.match(pharmacy, /angelGiftApi\.recycleAll\(idempotencyKey, campaignId\)/u)
})

test('Update check failure copy stays in the in-app dialog with close and retry actions', () => {
  const controller = read('src/features/app-update/controller.ts')
  const provider = read('src/features/app-update/UpdateProvider.tsx')
  assert.match(controller, /暂时无法获取版本信息，请稍后重试。/u)
  assert.match(provider, /<Modal visible=\{state\.visible\} transparent animationType="fade"/u)
  assert.match(provider, /检查更新失败/u)
  assert.match(provider, /update \? '稍后更新' : '关闭'/u)
  assert.match(provider, /'重试'/u)
  assert.doesNotMatch(provider, /Alert\.alert/u)
  assert.match(provider, /当前版本：\{state\.installed\?\.versionName\}/u)
})
