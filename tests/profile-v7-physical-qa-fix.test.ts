import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ApiError } from '../src/api/client'
import { settleCollectionList } from '../src/lib/profile-collection-load'
import { themeRevealInverseGradientStops } from '../src/theme/theme-transition'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

test('own post management actions use three equal centered cells without asymmetric gaps', () => {
  const shared = read('src/components/FullProfileView.tsx')
  assert.match(shared, /PROFILE_POST_SECTIONS\.map\(\(section\) =>/)
  assert.match(shared, /secondaryMenu: \{[^}]*flexDirection: 'row'[^}]*alignItems: 'stretch'/)
  assert.doesNotMatch(shared, /secondaryMenu: \{[^}]*gap:/)
  assert.match(shared, /secondaryAction: \{[^}]*flex: 1[^}]*alignItems: 'center'[^}]*justifyContent: 'center'/)
  assert.doesNotMatch(shared, /secondaryActionInner: \{[^}]*flex: 1/)
})

test('collection request settles on success, empty, 404, 500 and network failure; retry issues a new request', async () => {
  assert.deepEqual(await settleCollectionList(async () => ({ items: [{ id: 'one' }] })), { status: 'loaded', items: [{ id: 'one' }] })
  assert.deepEqual(await settleCollectionList(async () => ({ items: [] })), { status: 'loaded', items: [] })
  for (const error of [new ApiError(404, 'NOT_FOUND', 'missing'), new ApiError(500, 'INTERNAL', 'failed'), new Error('offline')]) {
    assert.deepEqual(await settleCollectionList(async () => { throw error }), { status: 'error' })
  }
  let calls = 0
  const request = async () => {
    calls += 1
    if (calls === 1) throw new ApiError(404, 'NOT_FOUND', 'missing')
    return { items: [{ id: 'after-retry' }] }
  }
  assert.deepEqual(await settleCollectionList(request), { status: 'error' })
  assert.deepEqual(await settleCollectionList(request), { status: 'loaded', items: [{ id: 'after-retry' }] })
  assert.equal(calls, 2)
})

test('collection errors remain visible until an explicit retry; neither list nor detail auto-retries errors', () => {
  const profile = read('src/components/FullProfileV7View.tsx')
  const shared = read('src/components/FullProfileView.tsx')
  const api = read('src/api/profile.ts')
  assert.match(api, /\$\{internalUserPath\(publicUserPath\(uid\)\)\}\/post-groups/)
  assert.match(profile, /settleCollectionList\(\(\) => profileApi\.postCollections\(uid\)\)/)
  assert.match(profile, /if \(current === 'idle'\) void loadGroups\('OWN_POSTS'\)/)
  assert.match(profile, /postSection !== 'groups' \|\| groupListStatus\.OWN_POSTS !== 'idle'/)
  assert.match(profile, /!current \|\| current\.status === 'idle'\) void loadGroup/)
  assert.match(profile, /onRetry=\{\(\) => void loadGroups\('OWN_POSTS', true\)\}/)
  assert.match(profile, /item\.groupId \? loadGroup\(item\.groupId/)
  assert.match(shared, /status === 'error'[\s\S]*?<ErrorView[^>]*onRetry=\{onRetry\}/)
  assert.match(read('src/api/client.ts'), /const timeoutMs = options\.timeoutMs \?\? 12_000/)
})

test.skip('theme uses one live UI palette beneath one spatial sweep accent', () => {
  const provider = read('src/theme/ThemePreferenceProvider.tsx')
  const layer = read('src/theme/ThemeTransitionLayer.tsx')
  assert.doesNotMatch(provider, /captureRef|captureThemeFrame|view-shot/)
  assert.doesNotMatch(layer, /<Image|MaskedView|snapshot|<Mask(?:\s|>)/)
  assert.match(layer, /<LinearGradient/)
  assert.match(layer, /testID="theme-transition-sweep"/)
  assert.match(layer, /withTiming\(1,/)
  assert.match(layer, /runOnJS\(finish\)/)
  assert.match(provider, /activeTransitionRef/)
  assert.match(provider, /<ThemeTransitionLayer transition=\{transition\}/)
  assert.match(provider, /THEME_CANONICAL_COMMIT/)
})

test('inverse radial mask is transparent at the center and opaque outside with a continuous feather', () => {
  const stops = themeRevealInverseGradientStops(900)
  assert.deepEqual(stops.filter((_, index) => index % 2 === 0), [0, 874 / 900, 887 / 900, 1])
  assert.equal(stops[1], 0x00ffffff)
  assert.equal(stops.at(-1), -1)
  assert.deepEqual(themeRevealInverseGradientStops(0), [0, -1, 1, -1])
})
