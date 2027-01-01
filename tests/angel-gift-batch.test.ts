import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { ApiError, type ApiClient } from '@/src/api/client'
import { createAngelGiftApi } from '@/src/api/angel-gift'
import { canAffordAngelGiftDraw, canSwitchAngelGiftCampaign, createPendingDrawRepository, isConfirmedVoidedAngelGiftDraw, isAngelGiftCampaignBound, isDefinitiveAngelGiftDrawRejection, parsePendingAngelGiftDraw, UNOWNED_BADGE_COLOR_MATRIX, visibleAngelGiftCampaigns } from '@/src/lib/angel-gift-batch'
import { shouldAnimateCollectorFoil } from '@/src/lib/angel-gift-material'
import type { AngelGiftDrawCount } from '@/src/types/angel-gift'

const option = (id: string, status = 'ACTIVE') => ({ id, title: `主题 ${id}`, status, drawCost: 7, remainingDraws: 12, availability: 'AVAILABLE' })
const page = (id: string) => ({
  moduleName: '天使的礼物', moduleSubtitle: '', isAuthenticated: true,
  user: { balance: 100, todayCount: 0, totalCount: 0 },
  campaign: { id, title: `主题 ${id}`, subtitle: null, description: null, status: 'ACTIVE', startsAt: null, endsAt: null, drawCost: 7, dailyDrawLimit: null, totalDrawLimit: null, prizePoolValid: true, collection: { visibleBadges: [], visibleOwnedCount: 0, visibleTotalCount: 0, collectionComplete: false, hiddenRevealedCount: 0, collectionRewardRevealed: false } },
  campaignOptions: [option('a'), option('b'), option('c')], upcomingCampaign: null, history: [], historyHasMore: false,
})
const draw = (index: number, campaignId = 'a') => ({
  id: `draw-${index}`, campaignId, campaignTitle: `主题 ${campaignId}`, drawCost: 7, prizeType: 'BADGE', prizeName: `badge ${index}`,
  badge: { id: `badge-${index}`, name: `badge ${index}`, imageUrl: null, rarity: index % 2 ? 'RARE' : 'LEGENDARY' },
  rewardAmount: null, resultType: index ? 'BADGE_DUPLICATE' : 'BADGE_NEW', isNewBadge: index === 0, isDuplicate: index > 0,
  duplicateQuantity: index ? 1 : 0, balanceBefore: 100, balanceAfter: 93, drawAt: '2026-10-30T00:00:00.000Z',
})
const response = (draws: ReturnType<typeof draw>[], campaignId = 'a') => ({ ok: true, data: { duplicateRequest: false, draws, draw: draws[0], balance: 70, duplicateTotal: 2, duplicateRequired: null, page: page(campaignId) } })

test('server order selects at most two active titles without fabricating themes', () => {
  assert.deepEqual(visibleAngelGiftCampaigns([]), [])
  assert.deepEqual(visibleAngelGiftCampaigns([option('a')]).map((v) => v.id), ['a'])
  assert.deepEqual(visibleAngelGiftCampaigns([option('a'), option('b')]).map((v) => v.id), ['a', 'b'])
  assert.deepEqual(visibleAngelGiftCampaigns([option('paused', 'PAUSED'), option('b'), option('a'), option('c')]).map((v) => v.id), ['b', 'a'])
})

test('theme switching is blocked in flight and a stale loaded campaign cannot be used for a draw', () => {
  assert.equal(canSwitchAngelGiftCampaign('a', 'b', true), false)
  assert.equal(canSwitchAngelGiftCampaign('a', 'b', false), true)
  assert.equal(canSwitchAngelGiftCampaign('a', 'a', false), false)
  assert.equal(isAngelGiftCampaignBound('b', 'a'), false)
  assert.equal(isAngelGiftCampaignBound('b', 'b'), true)
  assert.equal(isAngelGiftCampaignBound(null, 'a'), false)
})

test('the screen exposes title-only theme buttons and binds drawing and cabinet to the selected campaign', () => {
  const screen = readFileSync('src/components/AngelGiftScreen.tsx', 'utf8')
  const tabs = screen.slice(screen.indexOf('<View style={styles.themeTabs}>'), screen.indexOf('{switching ? <View style={styles.themeLoading}>'))
  assert.match(tabs, /options\.map/)
  assert.match(tabs, /\{option\.title\}/)
  assert.doesNotMatch(tabs, /option\.(subtitle|description|visualUrl|startsAt|endsAt)/)
  assert.match(tabs, /disabled=\{drawing \|\| switching \|\| Boolean\(batchDraws\) \|\| drawConfirmationOpening \|\| Boolean\(drawConfirmation\) \|\| isAngelGiftDrawLocked\(revealPhase\)\}/)
  assert.match(screen, /isAngelGiftCampaignBound\(selectedCampaignRef\.current, campaign\.id\)/)
  assert.match(screen, /data=\{campaign\?\.cdShelf \|\| preview \? \[\] : campaign\?\.collection\.visibleBadges \|\| \[\]\}/)
  assert.match(screen, /<DiscRoom[\s\S]*?shelf=\{campaign\.cdShelf\}[\s\S]*?!preview && <>[\s\S]*?<DiscCabinet \/>/)
  assert.match(screen, /setPage\(result\.page\)/)
  assert.match(screen, /<SectionHeading>勋章柜<\/SectionHeading>/)
})

test('switching loads the requested campaign and preserves server ownership data', async () => {
  const calls: string[] = []
  const client = { get: async (path: string) => { calls.push(path); return { ok: true, data: page(path.includes('campaignId=b') ? 'b' : 'a') } } } as unknown as ApiClient
  const api = createAngelGiftApi(client)
  assert.equal((await api.status()).campaign?.id, 'a')
  const next = await api.status('b')
  assert.equal(next.campaign?.id, 'b')
  assert.deepEqual(next.campaignOptions.map((v) => v.id), ['a', 'b', 'c'])
  assert.deepEqual(calls, ['/api/angel-gift', '/api/angel-gift?campaignId=b'])
})

test('single, five and ten draws each send one server request for the selected campaign', async () => {
  const calls: { campaignId: string; drawCount: AngelGiftDrawCount; idempotencyKey: string }[] = []
  const client = { post: async (_path: string, body: typeof calls[number]) => { calls.push(body); return response(Array.from({ length: body.drawCount }, (_, i) => draw(i, body.campaignId)), body.campaignId) } } as unknown as ApiClient
  const api = createAngelGiftApi(client)
  for (const count of [1, 5, 10] as const) {
    const result = await api.draw({ campaignId: 'b', drawCount: count, idempotencyKey: `request-${count}` })
    assert.equal(result.draws.length, count)
    assert.equal(result.page?.campaign?.id, 'b')
    assert.equal(result.draws[0].isNewBadge, true)
    if (count > 1) assert.equal(result.draws[1].isDuplicate, true)
    assert.equal(result.draws[0].badge?.rarity, 'LEGENDARY')
  }
  assert.deepEqual(calls.map((c) => [c.campaignId, c.drawCount]), [['b', 1], ['b', 5], ['b', 10]])
})

test('batch response with wrong count, duplicate IDs or a different campaign is rejected', async () => {
  for (const results of [[draw(0)], [draw(0), draw(0), draw(2), draw(3), draw(4)], Array.from({ length: 5 }, (_, i) => draw(i, i === 4 ? 'b' : 'a'))]) {
    const client = { post: async () => response(results) } as unknown as ApiClient
    await assert.rejects(() => createAngelGiftApi(client).draw({ campaignId: 'a', drawCount: 5, idempotencyKey: 'one-request' }), (error: unknown) => error instanceof ApiError && error.code === 'API_CONTRACT_ERROR')
  }
  const nineResults = Array.from({ length: 9 }, (_, i) => draw(i))
  const tenClient = { post: async () => response(nineResults) } as unknown as ApiClient
  await assert.rejects(() => createAngelGiftApi(tenClient).draw({ campaignId: 'a', drawCount: 10, idempotencyKey: 'ten-request' }), (error: unknown) => error instanceof ApiError && error.code === 'API_CONTRACT_ERROR')
})

test('batch reveal uses one timeline, supports reduced motion and renders every server result', () => {
  const reveal = readFileSync('src/components/angel-gift/AngelGiftBatchReveal.tsx', 'utf8')
  assert.match(reveal, /draws\.length === 10 \? 1900 : 1500/)
  assert.match(reveal, /draws\.map\(\(draw/)
  assert.match(reveal, /!reduced \? draws\.map/)
  assert.match(reveal, /cancelAnimation\(progress\)/)
  assert.match(reveal, /onRequestClose=\{shown \? onClose : skip\}/)
  assert.doesNotMatch(reveal, /Math\.random|setInterval\(/)
})

test('server insufficient-balance and network failures are not turned into successful draws', async () => {
  for (const failure of [new ApiError(409, 'INSUFFICIENT_POINTS', '余额不足'), new ApiError(0, 'NETWORK_ERROR', 'network')]) {
    const client = { post: async () => { throw failure } } as unknown as ApiClient
    await assert.rejects(() => createAngelGiftApi(client).draw({ campaignId: 'a', drawCount: 10, idempotencyKey: 'same-key' }), (error: unknown) => error === failure)
  }
  assert.equal(isDefinitiveAngelGiftDrawRejection('INSUFFICIENT_POINTS'), true)
  assert.equal(isDefinitiveAngelGiftDrawRejection('CAMPAIGN_ENDED'), true)
  assert.equal(isDefinitiveAngelGiftDrawRejection('NETWORK_ERROR'), false)
  assert.equal(isDefinitiveAngelGiftDrawRejection('API_CONTRACT_ERROR'), false)
  assert.equal(isDefinitiveAngelGiftDrawRejection('IDEMPOTENCY_KEY_INVALID'), false)
})

test('pending requests survive a retry and remain isolated by user', async () => {
  const memory = new Map<string, string>()
  const storage = { getItemAsync: async (key: string) => memory.get(key) ?? null, setItemAsync: async (key: string, value: string) => { memory.set(key, value) }, deleteItemAsync: async (key: string) => { memory.delete(key) } }
  const repository = createPendingDrawRepository(storage, async (userId) => `user.${userId}`)
  const pending = { campaignId: 'a', drawCount: 5 as const, idempotencyKey: 'stable-key' }
  await repository.save('user-a', pending)
  assert.deepEqual(await repository.read('user-a'), pending)
  assert.equal(await repository.read('user-b'), null)
  const retry = await repository.read('user-a')
  assert.deepEqual(retry, pending)
  await repository.clear('user-a')
  assert.equal(await repository.read('user-a'), null)
  await assert.rejects(() => createPendingDrawRepository({ ...storage, setItemAsync: async () => { throw new Error('storage unavailable') } }, async (userId) => userId).save('user-a', pending))
  assert.throws(() => parsePendingAngelGiftDraw('{broken'))
  assert.throws(() => parsePendingAngelGiftDraw(JSON.stringify({ ...pending, drawCount: 99 })))
})

test('a timed-out batch is retried only on request with the original idempotency key', async () => {
  const memory = new Map<string, string>()
  const repository = createPendingDrawRepository({ getItemAsync: async (key) => memory.get(key) ?? null, setItemAsync: async (key, value) => { memory.set(key, value) }, deleteItemAsync: async (key) => { memory.delete(key) } }, async (userId) => userId)
  const pending = { campaignId: 'b', drawCount: 5 as const, idempotencyKey: 'stable-request' }
  await repository.save('user-a', pending)
  const calls: unknown[] = []
  const client = { post: async (_path: string, body: unknown) => {
    calls.push(body)
    if (calls.length === 1) throw new ApiError(0, 'TIMEOUT', 'timeout')
    return { ...response(Array.from({ length: 5 }, (_, index) => draw(index, 'b')), 'b'), data: { ...response(Array.from({ length: 5 }, (_, index) => draw(index, 'b')), 'b').data, duplicateRequest: true } }
  } } as unknown as ApiClient
  const api = createAngelGiftApi(client)
  await assert.rejects(() => api.draw(pending))
  assert.equal(calls.length, 1)
  const saved = await repository.read('user-a')
  assert.ok(saved)
  assert.equal((await api.draw(saved)).duplicateRequest, true)
  assert.deepEqual(calls[0], calls[1])
  await repository.clear('user-a')
})

test('server-supplied price and remaining limit gate each count', () => {
  assert.equal(canAffordAngelGiftDraw(70, 7, 10, 10), true)
  assert.equal(canAffordAngelGiftDraw(69, 7, 10, 10), false)
  assert.equal(canAffordAngelGiftDraw(70, 7, 9, 10), false)
  assert.equal(canAffordAngelGiftDraw(35, 7, null, 5), true)
  assert.equal(canAffordAngelGiftDraw(100, 0, null, 1), false)
})

test('unowned artwork becomes neutral grey while preserving brightness and detail; owned foil is unaffected', () => {
  const matrix = UNOWNED_BADGE_COLOR_MATRIX
  const channel = (row: number, rgb: number[]) => matrix[row * 5] * rgb[0] + matrix[row * 5 + 1] * rgb[1] + matrix[row * 5 + 2] * rgb[2] + matrix[row * 5 + 4]
  for (const rgb of [[1, 0, 0], [0.2, 0.5, 0.7]]) assert.ok(Math.abs(channel(0, rgb) - channel(1, rgb)) < 0.00001 && Math.abs(channel(1, rgb) - channel(2, rgb)) < 0.00001)
  assert.ok(channel(0, [1, 1, 1]) > channel(0, [0, 0, 0]))
  assert.equal(matrix[18], 0.82)
  assert.equal(shouldAnimateCollectorFoil(true, false, false, 'compact'), false)
  assert.equal(shouldAnimateCollectorFoil(true, true, false, 'compact'), true)
})

test('recycling is bound to the selected campaign without changing server amounts', async () => {
  let sent: unknown
  const client = { post: async (_path: string, body: unknown) => { sent = body; return { ok: true, data: { duplicateRequest: false, campaignId: 'b', recycledCount: 2, recycledTypeCount: 1, rewardAmount: 16, balance: 100, duplicateTotal: 0, page: page('b') } } } } as unknown as ApiClient
  const result = await createAngelGiftApi(client).recycleAll('recycle-key', 'b')
  assert.deepEqual(sent, { idempotencyKey: 'recycle-key', campaignId: 'b' })
  assert.equal(result.rewardAmount, 16)
})

for (const count of [1,5,10] as const) {
  test('CD recovery accepts only the committed batch for the original campaign, count '+count, async () => {
    const request={campaignId:'a',idempotencyKey:'lost-response',drawCount:count}
    const draws=Array.from({length:count},(_,i)=>draw(i))
    const data={...response(draws).data,duplicateRequest:true,page:undefined}
    const client=createAngelGiftApi({post:async (path:string,body:unknown,options:{authenticated:boolean})=>{
      assert.equal(path,'/api/angel-gift/draw-result')
      assert.deepEqual(body,request)
      assert.equal(options.authenticated,true)
      return {ok:true,data}
    }} as unknown as ApiClient)
    const receipt=await client.committed(request)
    assert.equal(receipt?.draws.length,count)
    assert.equal(receipt?.page,null)
    data.draws[0]=draw(0,'b')
    await assert.rejects(client.committed(request), {code:'API_CONTRACT_ERROR'})
  })
}
test('unknown draw status cannot silently authorize a second charge',async()=>{
  for(const status of [404,503]){
    const api=createAngelGiftApi({post:async()=>{throw new ApiError(status,'DRAW_RESULT_PENDING','pending')}} as unknown as ApiClient)
    const result=api.committed({campaignId:'a',idempotencyKey:'key',drawCount:1})
    if(status===404)assert.equal(await result,null)
    else await assert.rejects(result,{status:503})
  }
})


test('collection motion uses only public server metadata or an official poster and never makes hidden motion public', async () => {
  const base=page('a')
  const poster='https://media.ecfc.fans/badges/motion-posters/11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222.webp'
  const badge=(id:string,imageUrl:string|null,isHidden=false,motion=false)=>({id,name:id,imageUrl,rarity:'COMMON',isHidden,isOwned:true,obtainedAt:null,motion})
  const fixture={...base,campaign:{...base.campaign,collection:{...base.campaign.collection,visibleBadges:[badge('public-poster',poster),badge('hidden',poster,true,true),badge('wrong-origin',poster.replace('media.ecfc.fans','outside.invalid')),badge('public-flag',null,false,true)]}}}
  const client={get:async()=>({ok:true,data:fixture})} as unknown as ApiClient
  const result=await createAngelGiftApi(client).status()
  assert.deepEqual(result.campaign?.collection.visibleBadges.map(v=>[v.id,v.motion===true]),[['public-poster',true],['hidden',false],['wrong-origin',false],['public-flag',true]])
})

test('voided receipts clear only an exact persisted request, never a generic conflict or a different account', async () => {
  const memory=new Map<string,string>()
  const repository=createPendingDrawRepository({getItemAsync:async k=>memory.get(k)??null,setItemAsync:async(k,v)=>{memory.set(k,v)},deleteItemAsync:async k=>{memory.delete(k)}},async id=>id)
  const prior={campaignId:'a',idempotencyKey:'old-void-ten',drawCount:10 as const}
  const fresh={...prior,idempotencyKey:'fresh'}
  await repository.save('a',prior)
  await repository.save('b',fresh)
  assert.equal(isConfirmedVoidedAngelGiftDraw(409,'IDEMPOTENCY_KEY_INVALID'),false)
  assert.equal(isConfirmedVoidedAngelGiftDraw(503,'DRAW_RESULT_VOIDED'),false)
  assert.equal(isConfirmedVoidedAngelGiftDraw(409,'DRAW_RESULT_VOIDED'),true)
  let draws=0
  const client={post:async(path:string)=>{if(path.endsWith('/draw-result'))throw new ApiError(409,'DRAW_RESULT_VOIDED','voided');draws++;return response([draw(0)])}} as unknown as ApiClient
  await assert.rejects(()=>createAngelGiftApi(client).committed(prior),(e:unknown)=>e instanceof ApiError&&isConfirmedVoidedAngelGiftDraw(e.status,e.code))
  assert.equal(draws,0)
  assert.equal(await repository.clearMatching('a',fresh),false)
  assert.deepEqual(await repository.read('a'),prior)
  assert.equal(await repository.clearMatching('a',prior),true)
  assert.equal(await repository.read('a'),null)
  assert.deepEqual(await repository.read('b'),fresh)
  assert.equal(draws,0)
  await repository.save('a',fresh)
  assert.equal(await repository.clearMatching('a',prior),false)
  assert.deepEqual(await repository.read('a'),fresh)
})