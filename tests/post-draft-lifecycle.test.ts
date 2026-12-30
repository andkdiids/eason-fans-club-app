import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { canConfirmDraftSelection, compatibleNativeDraft, DraftSaveReplay, mergeDraftPage, readDraftPage, type DraftRow } from '../src/lib/post-draft-lifecycle'
import { adoptOwnerLegacyDraft, deleteOwnerDrafts, listOwnerDrafts, publishOwnerDraft, saveLegacyDraft, saveOwnerDraft, type DraftPayload } from '../src/api/post-draft-lifecycle'
import { ApiError, ApiClient } from '../src/api/client'
import type { CloudDraft } from '../src/types/phase4'

const id = 'e608a763-10f2-4ca2-899c-60fca3355e67'
const other = '30cbf1d2-8684-41e3-a2a3-fd243eba6999'
const key = '663eb464-30bb-4b3d-8ae9-66c7a645f342'
const now = '2026-12-19T04:30:00.000Z'
const legacy: CloudDraft = { id, version: 4, updatedAt: now, boardId: 'b', title: '示例标题', content: '示例正文', imageUrls: [], topicNames: [] }
const row: DraftRow = { id, version: 4, state: 'ACTIVE', updatedAt: now, draft: legacy }
const inactive: DraftRow = { id, version: 5, state: 'DELETED', updatedAt: now }
const payload = { boardId: 'b', title: '示例标题', content: '示例正文', richContent: { type: 'doc', content: [] }, imageUrls: [] } as DraftPayload
type Api = Pick<ApiClient, 'get' | 'post' | 'put' | 'request'>

function fixture(replies: unknown[]) {
  const calls: { method: string; args: unknown[] }[] = []
  const call = (method: string) => async (...args: unknown[]) => {
    calls.push({ method, args })
    const response = replies.shift()
    if (response instanceof Error) throw response
    return response
  }
  return { calls, api: { get: call('GET'), post: call('POST'), put: call('PUT'), request: call('request') } as Api }
}

test('strict probe recognizes legacy and exact disabled signal, never downgrades a known exact v2 draft', async () => {
  const old = { ok: true, draftCount: 1, draft: legacy }
  const compatible = fixture([old])
  assert.equal((await listOwnerDrafts({}, compatible.api)).protocol, 'legacy')
  const disabled = new ApiError(404, 'DRAFT_LIFECYCLE_DISABLED', 'off')
  const fallback = fixture([disabled, old])
  assert.equal((await listOwnerDrafts({}, fallback.api)).legacy?.id, id)
  assert.deepEqual(fallback.calls[1], { method: 'GET', args: ['/api/posts/draft', { authenticated: true }] })
  const exact = fixture([disabled, old])
  await assert.rejects(listOwnerDrafts({ ids: [id] }, exact.api), { code: 'DRAFT_LIFECYCLE_DISABLED' })
  assert.equal(exact.calls.length, 1)
  const unknown = fixture([new ApiError(401, 'UNAUTHENTICATED', 'login'), old])
  await assert.rejects(listOwnerDrafts({}, unknown.api), { code: 'UNAUTHENTICATED' })
  assert.equal(unknown.calls.length, 1)
  assert.throws(() => readDraftPage({ ...old, drafts: [] }), /INVALID_DRAFT_PROTOCOL/)
})

test('owner tombstones prevent stale list rehydration and confirmation refuses changed or processing rows', async () => {
  const stale = (await listOwnerDrafts({ ids: [id] }, fixture([{ ok: true, writesEnabled: false, drafts: [inactive], legacyDraft: null }]).api)).rows
  assert.equal(stale[0].state, 'DELETED')
  assert.deepEqual(mergeDraftPage([row], [inactive], new Set(), true), [])
  assert.deepEqual(mergeDraftPage([row], [row], new Set([id]), true), [])
  assert.equal(canConfirmDraftSelection([{id, version: 3}], [row]), false)
  assert.equal(canConfirmDraftSelection([{id, version: 4}], [{...row, state: 'SUBMITTING'}]), false)
  assert.equal(canConfirmDraftSelection([{id, version: 4}], [row]), true)
  const unexpected = fixture([{ok:true, writesEnabled:true, drafts:[row], legacyDraft:null}])
  await assert.rejects(listOwnerDrafts({ids:[other]}, unexpected.api), /INVALID_DRAFT_IDENTITY/)
})

test('delete transmits the immutable exact selection, rejects partial receipts and never makes a bare fallback request', async () => {
  const selection = [{ id, version: 4 }, { id: other, version: 27 }]
  const fail = fixture([{ ok: true, deleted: [id] }])
  await assert.rejects(deleteOwnerDrafts(selection, fail.api), /UNCONFIRMED_DRAFT_DELETION/)
  assert.deepEqual(fail.calls, [{ method: 'request', args: ['/api/posts/draft', { method: 'DELETE', body: { drafts: selection }, authenticated: true, headers: { 'X-Post-Draft-Lifecycle': '2' } }] }])
  const retry = fixture([{ ok: true, deleted: [id, other] }])
  assert.deepEqual(await deleteOwnerDrafts(selection, retry.api), [id, other])
  const single = fixture([{ ok: true, deleted: [id] }])
  assert.deepEqual(await deleteOwnerDrafts([selection[0]], single.api), [id])
  assert.deepEqual(single.calls, [{ method: 'request', args: ['/api/posts/draft', { method: 'DELETE', body: { drafts: [selection[0]] }, authenticated: true, headers: { 'X-Post-Draft-Lifecycle': '2' } }] }])
  const oldServer = fixture([new ApiError(404, 'NOT_FOUND', 'unsupported')])
  await assert.rejects(deleteOwnerDrafts([selection[0]], oldServer.api))
  assert.deepEqual(oldServer.calls, single.calls)
  const duplicate = fixture([])
  await assert.rejects(deleteOwnerDrafts([selection[0], selection[0]], duplicate.api), /INVALID_DRAFT_SELECTION/)
  assert.equal(duplicate.calls.length, 0)
})

test('draft save/version and idempotent post receipt preserve exact identity and unchanged create key', async () => {
  const save = fixture([{ ok: true, draft: row }, { ok: true, draft: legacy }, { ok: true, draft: row }])
  assert.equal((await saveOwnerDraft(id, 4, payload, save.api)).id, id)
  await saveLegacyDraft(legacy, payload, save.api)
  await adoptOwnerLegacyDraft(legacy, save.api)
  assert.deepEqual(save.calls[1].args[1], { ...payload, expectedVersion: 4, expectedDraftId: id })
  assert.deepEqual(save.calls[2].args[1], { draftId: id, expectedVersion: 4, adoptLegacy: true })
  const retries = fixture([new ApiError(503, 'TEMP', 'offline'), { post: { id: 'post' }, videoProcessingStatus: 'PROCESSING' }])
  const attempt = { createKey: key, draft: row, protocol: 'v2' as const, payload }
  await assert.rejects(publishOwnerDraft(attempt, retries.api))
  assert.equal((await publishOwnerDraft(attempt, retries.api)).videoProcessingStatus, 'PROCESSING')
  assert.deepEqual(retries.calls[0], retries.calls[1])
  const compatible = fixture([{ post: { id: 'post' }, publicationStatus: 'PUBLISHED' }])
  const singleton = { ...legacy, id: 'cd12345678901234567890123' }
  await publishOwnerDraft({ ...attempt, draft: singleton, protocol: 'legacy' }, compatible.api)
  assert.deepEqual(compatible.calls[0].args[2], { authenticated: true, headers: { 'X-Post-Create-Key': key, 'X-Post-Draft-Id': singleton.id, 'X-Post-Draft-Version': '4', 'X-Post-Draft-Updated-At': now } })
})

test('validated mixed video ordering is editable but malformed, private, and sticker drafts fail closed', () => {
  assert.equal(compatibleNativeDraft(legacy), true)
  const validVideo='12345678-1234-4234-8234-123456789abc'
  assert.equal(compatibleNativeDraft({...legacy,imageUrls:['a'],videoAssetIds:[validVideo],mediaOrder:{version:1,kinds:'VI'}}),true)
  assert.equal(compatibleNativeDraft({...legacy,imageUrls:['a'],videoAssetIds:[validVideo],mediaOrder:{version:1,kinds:'VV'}}),false)
  for (const changes of [{videoAssetIds:['x']}, {mediaOrder:['x']}, {pendingSticker:{id:'x'}}, {publishSettings:{visibility:'PRIVATE', mode:'IMMEDIATE', scheduledLocal:''}}]) {
    assert.equal(compatibleNativeDraft({ ...legacy, ...changes }), false)
  }
  assert.equal(compatibleNativeDraft({ ...legacy, publishSettings:{visibility:'PUBLIC',mode:'SCHEDULED',scheduledLocal:'2026-12-19T23:15'} }), true)
})

test('a lost save reply is reconciled with its original draft snapshot before sending newer local edits', async () => {
  const replay = new DraftSaveReplay<{ title: string }>()
  const sent: string[] = []
  const send = async (value: { title: string }) => {
    sent.push(value.title)
    if (sent.length === 1) throw new Error('response lost')
    return value.title
  }
  await assert.rejects(replay.save({ title: 'old' }, send, () => false), /response lost/)
  assert.equal(replay.hasPending, true)
  assert.equal(await replay.save({ title: 'new' }, send, () => false), 'new')
  assert.deepEqual(sent, ['old', 'old', 'new'])
  assert.equal(replay.hasPending, false)
})
// Wire-level fixture mirrors Web #516 (830cb9fa) response and header contract.
// This uses real ApiClient HTTP/Bearer serialization, NOT the Web route or a production account.
test('actual HTTP draft transport preserves exact identities, user scope and idempotent delete receipt', async () => {
  const observed: { method: string; owner: string; path: string; ids: string[]; body: unknown; protocol: string | undefined; cookie: string | undefined }[] = []
  let current: DraftRow = row
  let deleteGrants = 0
  let loseFirstReceipt = true
  let serverError: unknown
  const server = createServer(async (req, res) => {
    try {
      const owner = String(req.headers.authorization || '')
      const url = new URL(req.url!, 'http://127.0.0.1')
      const ids = url.searchParams.getAll('id')
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const body: unknown = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null
      const protocol = String(req.headers['x-post-draft-lifecycle'] || '') || undefined
      observed.push({ method: req.method!, owner, path: url.pathname, ids, body, protocol, cookie: req.headers.cookie })
      assert.equal(url.pathname, '/api/posts/draft')
      const json = (status: number, payload: unknown) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' })
        res.end(JSON.stringify(payload))
      }
      assert.equal(protocol, '2')
      assert.equal(req.headers.cookie, undefined)
      assert.ok(owner === 'Bearer qa-owner-a' || owner === 'Bearer qa-owner-b')
      if (req.method === 'GET') {
        json(200, { ok: true, writesEnabled: true, drafts: owner === 'Bearer qa-owner-a' && ids.includes(id) ? [current] : [], legacyDraft: null })
      } else if (req.method === 'DELETE') {
        const selection = (body as { drafts: { id: string; version: number }[] }).drafts
        assert.equal(selection.length, 1)
        assert.equal(selection[0].id, id)
        if (owner !== 'Bearer qa-owner-a') return json(409, { ok: false, code: 'DRAFT_GONE' })
        if (current.state === 'ACTIVE' && selection[0].version !== current.version) return json(409, { ok: false, code: 'DRAFT_CONFLICT' })
        if (current.state === 'ACTIVE') {
          current = inactive
          deleteGrants++
          if (loseFirstReceipt) {
            loseFirstReceipt = false
            // Simulate a committed DELETE whose HTTP reply never reaches the device.
            req.socket.destroy()
            return
          }
        }
        json(200, { ok: true, deleted: [id] })
      } else assert.fail('Unexpected wire method: ' + req.method)
    } catch (error) {
      serverError = error
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const makeClient = (token: string) => {
      const client = new ApiClient(`http://127.0.0.1:${address.port}`)
      client.configureAuthSession({ getRefreshToken: async () => null, saveRefreshToken: async () => undefined,
        clearRefreshToken: async () => undefined, refresh: async () => { throw new Error('Unexpected token refresh') } })
      client.setAccessToken(token)
      return client
    }
    const a = makeClient('qa-owner-a'), b = makeClient('qa-owner-b')
    assert.deepEqual((await listOwnerDrafts({ ids: [id, other] }, a)).rows, [row])
    assert.deepEqual((await listOwnerDrafts({ ids: [id] }, b)).rows, [])
    await assert.rejects(deleteOwnerDrafts([{ id, version: 4 }], b), { code: 'DRAFT_GONE' })
    await assert.rejects(deleteOwnerDrafts([{ id, version: 3 }], a), { code: 'DRAFT_CONFLICT' })
    assert.deepEqual((await listOwnerDrafts({ ids: [id] }, a)).rows, [row])
    const selection = [{ id, version: 4 }]
    await assert.rejects(deleteOwnerDrafts(selection, a))
    assert.deepEqual((await listOwnerDrafts({ ids: [id] }, a)).rows, [inactive])
    assert.deepEqual(await deleteOwnerDrafts(selection, a), [id])
    assert.equal(deleteGrants, 1)
    assert.deepEqual(observed[0].ids, [id, other])
    assert.deepEqual(observed.filter(item => item.method === 'DELETE' && item.owner === 'Bearer qa-owner-a').slice(-2).map(item => item.body), [{ drafts: selection }, { drafts: selection }])
    assert.equal(serverError, undefined)
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
})
