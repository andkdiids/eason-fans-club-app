import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveHomeIdentity } from '../src/lib/home-identity'
import { darkColors, lightColors } from '../src/theme/colors'

test('home header formats the authenticated user UID and keeps the real nickname and avatar', () => {
  assert.deepEqual(resolveHomeIdentity({ uid: 42, nickname: '  小院友  ', avatarUrl: ' https://cdn.example/avatar.png ' }), {
    nickname: '小院友',
    uidLabel: 'UID 00042',
    avatarUrl: 'https://cdn.example/avatar.png',
  })
})

test('missing or malformed profile fields use safe neutral fallbacks without inventing a UID', () => {
  assert.deepEqual(resolveHomeIdentity(null), { nickname: '院友', uidLabel: 'UID —', avatarUrl: null })
  assert.deepEqual(resolveHomeIdentity({ uid: 0, nickname: '', avatarUrl: null }), { nickname: '院友', uidLabel: 'UID —', avatarUrl: null })
  assert.deepEqual(resolveHomeIdentity({ uid: Number.MAX_SAFE_INTEGER + 1, nickname: '真实昵称', avatarUrl: null }), { nickname: '真实昵称', uidLabel: 'UID —', avatarUrl: null })
})

test('light theme is neutral white while dark mode keeps its separate dark palette', () => {
  assert.equal(lightColors.background, '#FFFFFF')
  assert.equal(lightColors.surface, '#FFFFFF')
  assert.equal(lightColors.border, '#E5E7EB')
  assert.equal(lightColors.text, '#171717')
  assert.equal(lightColors.textMuted, '#737373')
  assert.equal(darkColors.background, '#121212')
  assert.notEqual(darkColors.background, lightColors.background)
})

test('home still renders the real prescription and check-in APIs with safe loading/error states', () => {
  const home = readFileSync(resolve('app', '(tabs)', 'home.tsx'), 'utf8')
  assert.match(home, /prescriptionApi\.status\(\)/)
  assert.match(home, /prescriptionApi\.draw\(\)/)
  assert.match(home, /testID="home-today-prescription"/)
  assert.match(home, /prescription\.draw\?\.lyric\?\.songTitle/)
  assert.match(home, /prescription\.draw\?\.lyric\?\.text/)
  assert.match(home, /loading \? '正在读取状态' : '状态暂不可用'/)
  assert.match(home, /prescriptionError/)
  assert.match(home, /router\.push\('\/checkin'\)/)
  assert.match(home, /testID="home-today-checkin"/)
  assert.match(home, /testID="home-ecenter-open"/)
  assert.match(home, /home-anywhere-door/)
})

test('home header displays AuthProvider identity beside the theme control without a second profile request', () => {
  const home = readFileSync(resolve('app', '(tabs)', 'home.tsx'), 'utf8')
  assert.match(home, /const \{ status, authReady, user \} = useAuth\(\)/)
  assert.match(home, /resolveHomeIdentity\(user\)/)
  assert.match(home, /Avatar uid=\{user\?\.uid\} uri=\{identity\.avatarUrl\} label=\{identity\.nickname\}/)
  assert.match(home, /testID="home-user-nickname"/)
  assert.match(home, /testID="home-user-uid"/)
  assert.match(home, /numberOfLines=\{1\}[^\n]*headerNickname/)
  assert.match(home, /testID="home-theme-toggle"[\s\S]*testID="home-profile-link"/)
  assert.match(home, /onPress=\{\(\) => setAccountMenu\(true\)\} style=\{styles.headerAvatar\}/)
  assert.match(home, /accessibilityLabel="关闭首页账号菜单"/)
  assert.match(home, /justifyContent: 'flex-end'.*gap: 5/)
  assert.doesNotMatch(home, /userApi\.(?:get|profile)\(/)
})
