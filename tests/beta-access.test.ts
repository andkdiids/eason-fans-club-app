import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { BETA_INVITE_CODE_MAX_LENGTH, formatBetaCode } from '../src/beta/code'
import { withinGrace } from '../src/beta/grace'
import { BETA_CONFIG_CACHE_GRACE_MS } from '../src/beta/constants'

const root = join(process.cwd())
const source = (relativePath: string) => readFileSync(join(root, relativePath), 'utf8')

test('内测码输入保留服务端完整格式并只截断超出长度的字符', () => {
  const fullCode = 'ECFC-GJPC-HF7G-WZVV'
  assert.equal(BETA_INVITE_CODE_MAX_LENGTH, 19)
  assert.equal(formatBetaCode(fullCode), fullCode)
  assert.equal(formatBetaCode(` ${fullCode} `), fullCode)
  assert.equal(formatBetaCode('ecfc-gjpc-hf7g-wzvv'), fullCode)
  assert.equal(formatBetaCode('ECFCGJPCHF7GWZVV'), fullCode)
  assert.equal(formatBetaCode(`${fullCode}ZZ`), fullCode)
  assert.equal(formatBetaCode('7k4m'), 'ECFC-7K4M')
  const screen = source('src/beta/BetaGateScreen.tsx')
  assert.match(screen, /maxLength=\{BETA_INVITE_CODE_MAX_LENGTH\}/)
})

test('配置关闭只允许短暂缓存 grace，首次配置失败不能默认放行', () => {
  const now = Date.now()
  assert.equal(withinGrace(now - BETA_CONFIG_CACHE_GRACE_MS + 1, now), true)
  assert.equal(withinGrace(now - BETA_CONFIG_CACHE_GRACE_MS - 1, now), false)
  assert.equal(withinGrace(null, now), false)
})

test('Beta 凭证只在 SecureStore，API token 不进入 URL 或日志诊断', () => {
  const storage = source('src/beta/storage.ts')
  const client = source('src/api/client.ts')
  assert.match(storage, /expo-secure-store/)
  assert.doesNotMatch(storage, /AsyncStorage/)
  assert.doesNotMatch(client, /searchParams.*beta|betaToken.*URL/i)
  assert.doesNotMatch(client, /headers.*betaToken.*console\.log/i)
})

test('根布局先经过 BetaAccessProvider，再挂载 AuthProvider，深链不能绕过闸门', () => {
  const layout = source('app/_layout.tsx')
  assert.match(layout, /<BetaAccessProvider>/)
  assert.match(layout, /<AuthProvider>/)
  assert.match(layout, /<BetaAccessProvider>[\s\S]*<BetaAwareRoot onBootstrapReady=\{markBootstrapReady\} homeHeroCacheReady=\{homeHeroCacheReady\} popupReady=\{launchHidden\} \/>[\s\S]*<\/BetaAccessProvider>/)
  assert.match(layout, /function BetaAwareRoot[\s\S]*<AuthProvider>/)
  assert.match(layout, /status !== 'valid' && status !== 'bypassed'/)
})

test('所有 Mobile API 请求携带平台标识，服务端拒绝 Beta 时回到闸门', () => {
  const client = source('src/api/client.ts')
  assert.match(client, /X-ECFC-Client/)
  assert.match(client, /X-ECFC-App-Version/)
  assert.match(client, /BETA_REQUIRED/)
  assert.match(client, /onBetaRequired/)
})
