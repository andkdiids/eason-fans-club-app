import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createAngelGiftApi } from '@/src/api/angel-gift'
import { ApiClient, ApiError, type ApiClient as ApiClientType } from '@/src/api/client'
import { angelGiftErrorPresentation } from '@/src/lib/angel-gift-error'
import { classifyEcenterFeature, ECENTER_NATIVE_ROUTES } from '@/src/lib/phase6a'

const badge = { id: 'badge-1', name: '示例勋章', imageUrl: null, rarity: 'COMMON', isHidden: false, isOwned: true, obtainedAt: null }
const page = {
  moduleName: '天使的礼物', moduleSubtitle: '', isAuthenticated: true,
  user: { balance: 127, todayCount: 1, totalCount: 4 },
  campaign: {
    id: 'campaign-1', title: '本期主题', subtitle: null, description: null, status: 'ACTIVE', startsAt: null, endsAt: null,
    drawCost: 27, dailyDrawLimit: null, totalDrawLimit: null, prizePoolValid: true,
    collection: { visibleBadges: [badge], visibleOwnedCount: 1, visibleTotalCount: 1, collectionComplete: true, hiddenRevealedCount: 0, collectionRewardRevealed: false },
  },
  upcomingCampaign: null, history: [], historyHasMore: false,
}

test('ANGEL_GIFT_ENTRY_VISIBLE: E院中心 routes the existing row into the native screen', () => {
  assert.equal(ECENTER_NATIVE_ROUTES.ANGEL_GIFT, '/angel-gift')
  assert.equal(classifyEcenterFeature({ featureKey: 'ANGEL_GIFT', label: '天使的礼物', href: '/angel-gift' }), 'native')
})

test('ANGEL_GIFT_STATUS_LOAD and ANGEL_GIFT_BEARER_AUTH use authenticated ApiClient GET', async () => {
  const calls: { path: string; authenticated: boolean }[] = []
  const client = {
    get: async (path: string, options?: { authenticated?: boolean }) => {
      calls.push({ path, authenticated: options?.authenticated === true })
      return { ok: true, data: page }
    },
    post: async () => { throw new Error('unexpected request') },
  } as unknown as ApiClientType
  const result = await createAngelGiftApi(client).status()
  assert.equal(result.campaign?.id, 'campaign-1')
  assert.deepEqual(calls, [{ path: '/api/angel-gift', authenticated: true }])
})

test('ANGEL_GIFT_DRAW_REQUEST/401_REFRESH send only server inputs through authenticated ApiClient', async () => {
  let body: unknown
  let auth = false
  const draw = {
    id: 'draw-1', campaignId: 'campaign-1', campaignTitle: '本期主题', drawCost: 27, prizeType: 'BADGE', prizeName: '示例勋章',
    badge, rewardAmount: null, resultType: 'BADGE', isNewBadge: true, isDuplicate: false, duplicateQuantity: 0,
    balanceBefore: 127, balanceAfter: 100, drawAt: '2026-10-24T00:00:00.000Z',
  }
  const client = {
    get: async () => { throw new Error('unexpected request') },
    post: async (path: string, value: unknown, options?: { authenticated?: boolean }) => {
      assert.equal(path, '/api/angel-gift')
      body = value
      auth = options?.authenticated === true
      return { ok: true, data: { duplicateRequest: false, draws: [draw], draw, balance: 100, duplicateTotal: 0, duplicateRequired: null, page } }
    },
  } as unknown as ApiClientType
  const result = await createAngelGiftApi(client).draw({ campaignId: 'campaign-1', idempotencyKey: 'test-idempotency' })
  assert.equal(auth, true)
  assert.deepEqual(body, { campaignId: 'campaign-1', idempotencyKey: 'test-idempotency', drawCount: 1 })
  assert.equal(result.draw.id, 'draw-1')
  assert.equal(result.page?.user?.balance, 127)
  const clientSource = await readFile('src/api/client.ts', 'utf8')
  assert.match(clientSource, /!isSessionAuthenticationFailure\(error\.status, error\.code\)[\s\S]*refreshIfNeeded/u)
})

test('ANGEL_GIFT_STATUS expired Bearer uses shared 401 refresh and retries with the replacement token', async () => {
  const client = new ApiClient('https://api.example.test')
  let refreshCount = 0
  client.configureAuthSession({
    getRefreshToken: async () => 'fixture-refresh-token',
    saveRefreshToken: async () => {},
    clearRefreshToken: async () => {},
    refresh: async () => {
      refreshCount += 1
      return {
        accessToken: 'fixture-renewed-access',
        refreshToken: 'fixture-rotated-refresh',
        accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        refreshTokenExpiresAt: '2030-02-01T00:00:00.000Z',
      }
    },
  })
  client.setAccessToken('fixture-expired-access')
  const originalFetch = globalThis.fetch
  const calls: { path: string; authorization: string | null; credentials: RequestCredentials | undefined }[] = []
  globalThis.fetch = async (url, init) => {
    calls.push({
      path: String(url),
      authorization: new Headers(init?.headers).get('authorization'),
      credentials: init?.credentials as RequestCredentials | undefined,
    })
    return calls.length === 1
      ? Response.json({ ok: false, code: 'UNAUTHENTICATED' }, { status: 401 })
      : Response.json({ ok: true, data: page })
  }
  try {
    const result = await createAngelGiftApi(client).status()
    assert.equal(result.campaign?.id, 'campaign-1')
    assert.equal(refreshCount, 1)
    assert.equal(calls.length, 2)
    assert.equal(calls[0].path, calls[1].path)
    assert.equal(calls[0].authorization, 'Bearer fixture-expired-access')
    assert.equal(calls[1].authorization, 'Bearer fixture-renewed-access')
    assert.ok(calls.every((call) => call.credentials === 'omit'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('ANGEL_GIFT_COLLECTION, HIDDEN_RESULT and paginated history use server response contracts', async () => {
  const file = await readFile('src/components/AngelGiftScreen.tsx', 'utf8')
  const api = await readFile('src/api/angel-gift.ts', 'utf8')
  assert.match(file, /visibleBadges\.some\(\(badge\) => badge\.id === drawResult\.badge\?\.id && badge\.isHidden\)/u)
  assert.match(file, /hiddenRevealedCount/u)
  assert.match(file, /collectionComplete/u)
  assert.match(file, /angelGiftApi\.history\(campaign\.id, nextPage\)/u)
  assert.equal((api.match(/authenticated: true/g) || []).length, 5)
})

test('ANGEL_GIFT_PHARMACY parses server inventory and uses the authenticated batch endpoint', async () => {
  const calls: { path: string; body: unknown; authenticated: boolean }[] = []
  const duplicate = { total: 3, required: 2, recyclableCount: 2, recyclableReward: 16, recyclableTypeCount: 1, byBadge: [{ badgeId: 'badge-1', badgeName: '示例勋章', imageUrl: null, quantity: 3 }] }
  const pharmacyPage = { ...page, duplicate }
  const client = {
    get: async (path: string) => {
      calls.push({ path, body: null, authenticated: true })
      return { ok: true, data: pharmacyPage }
    },
    post: async (path: string, body: unknown, options?: { authenticated?: boolean }) => {
      calls.push({ path, body, authenticated: options?.authenticated === true })
      return { ok: true, data: { duplicateRequest: false, campaignId: 'campaign-1', recycledCount: 2, recycledTypeCount: 1, rewardAmount: 16, balance: 143, duplicateTotal: 1, page: pharmacyPage } }
    },
  } as unknown as ApiClientType
  const api = createAngelGiftApi(client)
  assert.equal((await api.status()).duplicate?.total, 3)
  const result = await api.recycleAll('fixture-idempotency-key')
  assert.equal(result.recycledCount, 2)
  assert.equal(result.page?.duplicate?.total, 3)
  assert.deepEqual(calls.at(-1), { path: '/api/angel-gift/recycle/all', body: { idempotencyKey: 'fixture-idempotency-key' }, authenticated: true })
})

test('ANGEL_GIFT_PHARMACY never presents missing inventory as zero or applies optimistic rewards', async () => {
  const source = await readFile('src/components/AngelGiftPharmacyScreen.tsx', 'utf8')
  assert.match(source, /暂时无法读取余药数量/u)
  assert.doesNotMatch(source, /0 枚余药/u)
  assert.match(source, /setPage\(next\)/u)
  assert.match(source, /const result = await angelGiftApi\.recycleAll/u)
  assert.match(source, /result\.page \|\| await angelGiftApi\.status\(campaignId\)/u)
  assert.match(source, /angelGiftApi\.recycleAll\(idempotencyKey, campaignId\)/u)
  assert.match(source, /retryKey\.current = idempotencyKey/u)
  assert.doesNotMatch(source, /balance\s*[-+]=|setBalance|setPoints/u)
  assert.match(source, /本次可回收 \{duplicate\.recyclableCount\} 枚余药/u)
  assert.match(source, /确认后将按照当前回收规则完成兑换/u)
})

test('ANGEL_GIFT_BADGE_VIEWER is owned-only, holographic, reduced-motion aware and removes its listener', async () => {
  const source = await readFile('src/components/AngelGiftScreen.tsx', 'utf8')
  const material = await readFile('src/components/angel-gift/BadgeMaterial.tsx', 'utf8')
  const reveal = await readFile('src/components/angel-gift/AngelGiftReveal.tsx', 'utf8')
  assert.match(material, /allowUnownedPress = false, allowHiddenPress = false/u)
  assert.match(material, /disabled=\{!canPress\}/u)
  assert.match(material, /badge\.isOwned \|\| \(allowUnownedPress && !hiddenUnowned\) \|\| \(allowHiddenPress && hiddenUnowned\)/u)
  assert.match(source, /selectedBadge\?\.isOwned \? <OwnedBadgeViewer/u)
  assert.match(material, /DeviceMotion\.isAvailableAsync\(\)/u)
  assert.match(material, /useAnimatedSensor\(SensorType\.ROTATION, \{ interval: 'auto'/u)
  assert.match(material, /resolveBadgeTilt\(reference\.value, angles, orientation\)/u)
  assert.match(material, /rotateX: `\$\{rotateX\.value\}deg`/u)
  assert.match(material, /rotateY: `\$\{rotateY\.value\}deg`/u)
  assert.match(material, /AppState\.addEventListener\('change'/u)
  assert.doesNotMatch(material, /Gesture\.Rotation|rotateZ|touchRotation|quaternion|matrix:/iu)
  assert.match(material, /sensorEnabled \? <BadgeMotionSensor/u)
  assert.match(material, /appStateSubscription\.remove\(\)/u)
  assert.match(material, /rgba\(245, 242, 235, 0\.94\)/u)
  assert.match(material, /shouldRunBadgeMotion\(enabled, AppState\.currentState\)/u)
  assert.match(material, /<CollectorCardSurface/u)
  assert.match(reveal, /已收入余药架/u)
  assert.match(material, /combineBadgeTilt\(/u)
  assert.match(material, /mode="viewer" clock=\{clock\} rotateX=\{rotateX\} rotateY=\{rotateY\}/u)
  assert.doesNotMatch(material, /shouldUpdateBadgeLighting|DeviceMotion\.setUpdateInterval/u)
  assert.doesNotMatch(source, /styles\.badgeHalo|styles\.revealHalo|badgeSilhouetteOverlay/u)
})

test('ANGEL_GIFT_DRAW_LOADING_LOCK, RESULT, ERROR and NO_CLIENT_RANDOM/REWARD', async () => {
  const file = await readFile('src/components/AngelGiftScreen.tsx', 'utf8')
  assert.match(file, /drawLock\.current \|\| \(!canDraw && !recovery\)/u)
  assert.match(file, /setDrawResult\(result\.draw\)/u)
  assert.match(file, /结果暂未确认。请使用原请求重试/u)
  assert.match(file, /savePendingAngelGiftDraw\(userId, request\)/u)
  assert.doesNotMatch(file, /Math\.random|setBalance|balance\s*[-+]=/u)
  assert.doesNotMatch(file, /hardcoded|mock success|模拟成功/iu)
  assert.match(file, /randomUUID\(\)/u)
})

test('ANGEL_GIFT_ERRORS_DISTINGUISH_NETWORK_AUTH_ACCESS_SERVER_AND_CONTRACT', () => {
  assert.equal(angelGiftErrorPresentation(new ApiError(0, 'NETWORK_ERROR', 'network'), 'fallback').kind, 'NETWORK')
  assert.equal(angelGiftErrorPresentation(new ApiError(401, 'UNAUTHENTICATED', 'expired'), 'fallback').kind, 'AUTH')
  const rejectedAfterRefresh = new ApiError(401, 'UNAUTHENTICATED', 'still unauthorized')
  rejectedAfterRefresh.authRetryDiagnostic = { initialStatus: 401, refreshAttempted: true, retryTokenPresent: true, retryStatus: 401 }
  assert.equal(angelGiftErrorPresentation(rejectedAfterRefresh, 'fallback').kind, 'SERVER')
  assert.equal(angelGiftErrorPresentation(new ApiError(403, 'FORBIDDEN', 'forbidden'), 'fallback').kind, 'ACCESS')
  assert.equal(angelGiftErrorPresentation(new ApiError(404, 'NOT_FOUND', 'missing'), 'fallback').kind, 'SERVER')
  assert.equal(angelGiftErrorPresentation(new ApiError(405, 'METHOD_NOT_ALLOWED', 'method'), 'fallback').kind, 'SERVER')
  assert.equal(angelGiftErrorPresentation(new ApiError(503, 'SERVER_ERROR', 'server'), 'fallback').kind, 'SERVER')
  assert.equal(angelGiftErrorPresentation(new ApiError(200, 'API_CONTRACT_ERROR', 'bad contract'), 'fallback').kind, 'CONTRACT')
})

test('Cantonese does not add a second beta gate', async () => {
  const file = await readFile('app/cantonese/index.tsx', 'utf8')
  assert.doesNotMatch(file, /BetaAccess|beta-gate|invite/i)
})
