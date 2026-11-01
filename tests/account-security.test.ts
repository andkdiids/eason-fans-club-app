import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { AccountSecurityApi } from '@/src/api/account-security'
import { ApiClient, ApiError } from '@/src/api/client'
import { accountSecurityErrorMessage } from '@/src/lib/account-security-errors'

const root = process.cwd()
const source = (path: string) => readFileSync(join(root, path), 'utf8')

test('public recovery calls are anonymous and never trigger a Bearer refresh', async () => {
  const calls: { method: string; path: string; body: unknown; options: unknown }[] = []
  const fake = {
    post: async (path: string, body: unknown, options: unknown) => {
      calls.push({ method: 'POST', path, body, options })
      return { message: 'ok', challenge: 'challenge-fixture', resetToken: 'reset-fixture' }
    },
  } as unknown as ApiClient
  const api = new AccountSecurityApi(fake)

  await api.startPasswordRecovery('eason@example.test')
  await api.verifyRecoveryAnswer('challenge-fixture', 'private-answer-fixture')
  await api.resetPassword('reset-fixture', 'private-password-fixture', 'private-password-fixture')

  assert.deepEqual(calls.map(({ path, options }) => ({ path, options })), [
    { path: '/api/auth/forgot-password/security/questions', options: { accessToken: null, skipRefresh: true } },
    { path: '/api/auth/forgot-password/security/verify', options: { accessToken: null, skipRefresh: true } },
    { path: '/api/auth/forgot-password/reset', options: { accessToken: null, skipRefresh: true } },
  ])
  assert.deepEqual(calls[1].body, { challenge: 'challenge-fixture', answers: [{ answer: 'private-answer-fixture' }] })
  assert.deepEqual(calls[2].body, { resetToken: 'reset-fixture', password: 'private-password-fixture', confirmPassword: 'private-password-fixture' })
})

test('logged-in security calls use the shared authenticated ApiClient', async () => {
  const calls: { method: string; path: string; options: unknown }[] = []
  const fake = {
    get: async (path: string, options: unknown) => { calls.push({ method: 'GET', path, options }); return {} },
    post: async (path: string, _body: unknown, options: unknown) => { calls.push({ method: 'POST', path, options }); return { message: 'ok' } },
    put: async (path: string, _body: unknown, options: unknown) => { calls.push({ method: 'PUT', path, options }); return { message: 'ok' } },
  } as unknown as ApiClient
  const api = new AccountSecurityApi(fake)

  await api.getStatus()
  await api.changePassword('current-fixture', 'new-password-fixture', 'new-password-fixture')
  await api.setSecurityQuestion('Question?', 'private-answer-fixture')
  await api.updateSecurityQuestion('current-fixture', 'Question 2?', 'private-answer-fixture-2')

  assert.deepEqual(calls.map(({ method, path, options }) => ({ method, path, options })), [
    { method: 'GET', path: '/api/account/security', options: { authenticated: true } },
    { method: 'POST', path: '/api/account/security/password/change', options: { authenticated: true } },
    { method: 'POST', path: '/api/account/security/questions', options: { authenticated: true } },
    { method: 'PUT', path: '/api/account/security/questions', options: { authenticated: true } },
  ])
})

test('server error categories get safe recovery copy', () => {
  assert.equal(accountSecurityErrorMessage(new ApiError(0, 'TIMEOUT', 'internal detail', undefined, 'TIMEOUT'), 'fallback'), '网络暂时无法连接，请检查网络后重试')
  assert.equal(accountSecurityErrorMessage(new ApiError(429, 'RATE_LIMITED', 'internal detail'), 'fallback'), '操作过于频繁，请稍后再试')
  assert.equal(accountSecurityErrorMessage(new ApiError(500, 'DATABASE_SECRET', 'internal detail'), 'fallback'), '服务暂时不可用，请稍后重试')
  assert.equal(accountSecurityErrorMessage(new ApiError(400, 'RESET_TOKEN_INVALID', 'server detail'), 'fallback'), '验证已过期或无效，请重新开始找回流程')
  assert.equal(accountSecurityErrorMessage(new ApiError(400, 'CURRENT_PASSWORD_INVALID', '当前密码不正确'), 'fallback'), '当前密码不正确')
  assert.equal(accountSecurityErrorMessage(new ApiError(401, 'HTTP_401', '操作未完成，请稍后重试'), 'fallback'), '操作未完成，请稍后重试')
  assert.equal(accountSecurityErrorMessage(new ApiError(401, 'UNAUTHENTICATED', 'expired'), 'fallback'), '登录状态已失效，请重新登录')
})

test('login and settings provide the two feature entry points', () => {
  assert.match(source('app/(auth)/login.tsx'), /router\.push\('\/forgot-password'\)/)
  assert.match(source('app/profile-settings.tsx'), /router\.push\('\/account-security'\)/)
})

test('recovery uses only the configured security-question method and keeps credentials in memory', () => {
  const screen = source('app/(auth)/forgot-password.tsx')
  assert.match(screen, /密保问题找回/)
  assert.match(screen, /response\.maskedQuestion/)
  assert.match(screen, /clearRecoverySecrets/)
  assert.match(screen, /RESET_TOKEN_INVALID/)
  assert.doesNotMatch(screen, /SecureStore|AsyncStorage|console\.(?:log|error)/)
  assert.doesNotMatch(screen, /发送验证码|短信验证码/)
})

test('settings owns logout and the security center only handles security features', () => {
  const center = source('app/account-security.tsx')
  const settings = source('app/profile-settings.tsx')
  const question = source('app/account-security-question.tsx')
  const password = source('app/change-password.tsx')
  assert.match(settings, /退出登录/)
  assert.match(settings, /确定要退出当前账号吗？/)
  assert.match(settings, /signOut\(\)/)
  assert.match(center, /修改密码/)
  assert.match(center, /设置密保问题/)
  assert.match(center, /手机号/)
  assert.match(center, /邮箱/)
  assert.doesNotMatch(center, /退出登录|signOut/)
  assert.match(question, /currentPassword/)
  assert.match(question, /clearSensitive/)
  assert.match(question, /authReady && authStatus === 'authenticated'/)
  assert.match(question, /if \(!canLoadAccountData\)/)
  assert.match(password, /authReady && authStatus === 'authenticated'/)
  assert.match(password, /if \(!canChangePassword\)/)
  assert.match(password, /signOut\(\)/)
  for (const screen of [center, question, password]) {
    assert.doesNotMatch(screen, /SecureStore|AsyncStorage|console\.(?:log|error)/)
  }
  assert.doesNotMatch(center, /status\.email\b|status\.phone\b/)
  assert.doesNotMatch(question, /answerHash|securityAnswer/)
})

test('account security results are discarded when the active account changes or the screen blurs', () => {
  const center = source('app/account-security.tsx')
  assert.match(center, /const \{ authReady, status: authStatus, sessionGeneration \} = useAuth\(\)/)
  assert.match(center, /authReady && authStatus === 'authenticated'/)
  assert.match(center, /if \(!canLoadAccountData\)/)
  assert.match(center, /登录后可查看账号安全信息/)
  assert.match(center, /sessionGenerationRef\.current = sessionGeneration/)
  assert.match(center, /requestedGeneration === sessionGenerationRef\.current/)
  assert.match(center, /requestId === requestSequence\.current/)
  assert.match(center, /return \(\) => \{ requestSequence\.current \+= 1 \}/)
  assert.match(center, /setStatus\(null\)/)
})

test('profile more menu opens a secure three-account switcher with relogin and local removal actions', () => {
  const profile = source('src/components/FullProfileV7View.tsx')
  const menu = source('src/components/FullProfileView.tsx')
  const sheet = source('src/components/AccountSwitcherSheet.tsx')
  const auth = source('src/auth/AuthProvider.tsx')
  const storage = source('src/auth/account-storage.ts')
  const adapter = source('src/auth/storage.ts')
  assert.match(profile, /onSwitchAccount=\{isSelf \? openAccountSwitcher : undefined\}/)
  assert.match(menu, /label="切换账号"/)
  assert.match(sheet, /savedAccounts\.slice\(0, 3\)/)
  assert.match(sheet, /UID \$\{formatPublicUid\(account\.uid\)\}/)
  assert.match(sheet, /beginAddAccount\(\)/)
  assert.match(sheet, /beginReloginAccount\(accountId\)/)
  assert.match(sheet, /只移除此设备保存的登录状态，不会删除私家E院账号或账号数据。/)
  assert.match(storage, /MAX_SAVED_ACCOUNTS = 3/)
  assert.match(adapter, /expo-secure-store/)
  assert.doesNotMatch(storage, /password|AsyncStorage/)
  assert.match(auth, /setSessionGeneration\(\(value\) => value \+ 1\)/)
  assert.match(auth, /activateMostRecentSavedAccount\(currentUserId \|\| undefined\)/)
})

test('feature screens use existing ECFC theme tokens and accessible touch controls', () => {
  const screens = [
    source('app/(auth)/forgot-password.tsx'),
    source('app/account-security.tsx'),
    source('app/change-password.tsx'),
    source('app/account-security-question.tsx'),
  ].join('\n')
  assert.match(screens, /theme\.colors\.background|<Screen>/)
  assert.match(screens, /accessibilityRole="button"/)
  assert.match(screens, /minHeight: 44|width: 44/)
})
