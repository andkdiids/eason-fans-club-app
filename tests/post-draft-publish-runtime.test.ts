import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

test('actual native composer holds the draft across a lost reply and processing, then finalizes only an exact published receipt', async () => {
  const file = readFileSync('app/create-post.tsx', 'utf8')
  const start = file.indexOf('  const publish = async () => {')
  const end = file.indexOf("  if (status !== 'authenticated')", start)
  assert.ok(start >= 0 && end > start)
  const script = ts.transpileModule(file.slice(start, end) + '\nmodule.exports = publish', { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const module = { exports: () => Promise.resolve() }
  const draft = { id: 'draft00000000000000000000', version: 8 }
  const attempts: unknown[] = [], routes: unknown[] = []
  const submitAttempt = { current: null }
  let saved = 0
  let lookup = 0
  runInNewContext(script, {
    module, publishing: false, draftBusy: { current: false }, blockedRef: { current: false }, submitAttempt,
    title: '清楚的标题', richContentToPlainText: () => '详细的正文文字', boardId: 'b1', richContent: {},
    publishMode: 'IMMEDIATE', scheduledLocal: '', expiryType: null, canScheduleNextDay: false, editPostId: undefined,
    setErrorMessage() {}, setPublishing() {}, setNotice() {}, setSubmitPending() {}, setDraftBlocked() {},
    saveTimer: { current: null }, sessionGenerationRef: { current: 3 }, mounted: { current: true },
    attachments: [{ id: 'img' }], removedAttachments: { current: new Set() },
    uploadOne: async () => 'https://fixture.invalid/img.webp', draftProtocol: { current: 'v2' },
    makeDraftPayload: (...args: unknown[]) => args,
    saveSnapshot: async () => { saved++; return draft },
    postPublishModePayload: () => ({ publishMode: 'IMMEDIATE' }),
    randomUUID: () => 'abcd1234-1234-4a12-8abc-1234567890ab',
    publishOwnerDraft: async (attempt: unknown) => {
      attempts.push(attempt)
      if (attempts.length === 1) throw new Error('response lost')
      return { post: { id: 'post1' }, ...(attempts.length === 2 ? { videoProcessingStatus: 'PROCESSING' } : {}) }
    },
    listOwnerDrafts: async (query: { ids: string[] }) => {
      assert.equal(query.ids[0], draft.id)
      lookup++
      return { rows: lookup === 1 ? [] : [{ id: draft.id, state: 'PUBLISHED' }] }
    },
    router: { replace: (route: unknown) => routes.push(route) }, postDetailRoute: (id: string) => '/post/' + id,
    user: { uid: '00001' }, ApiError: class extends Error {}, getUserFacingErrorMessage: () => '暂未确认',
  })
  await module.exports()
  await module.exports()
  assert.equal(lookup, 0)
  await module.exports()
  assert.deepEqual(routes, [])
  await module.exports()
  assert.equal(saved, 1)
  assert.equal(lookup, 2)
  assert.ok(attempts.every(attempt => attempt === attempts[0]))
  assert.deepEqual(routes, ['/post/post1'])
  assert.equal(submitAttempt.current, null)
})
