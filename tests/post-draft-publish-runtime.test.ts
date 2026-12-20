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
  const removeStart = file.indexOf('  const removeImage = (id: string) => {')
  const removeEnd = file.indexOf('\n  const ', removeStart + 10)
  assert.ok(removeStart >= 0 && removeEnd > removeStart)
  const script = ts.transpileModule(file.slice(removeStart, removeEnd) + '\n' + file.slice(start, end) + '\nmodule.exports = { publish, removeImage }', { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const module = { exports: { publish: () => Promise.resolve(), removeImage: (_id: string) => undefined } }
  const draft = { id: 'draft00000000000000000000', version: 8 }
  const attempts: unknown[] = [], routes: unknown[] = []
  const submitAttempt = { current: null }
  let saved = 0
  let lookup = 0
  const busy = { current: true }, blocked = { current: false }
  type Attachment = { id: string; state: string }
  const context = {
    attachments: [{ id: 'failed-img', state: 'failed' }] as Attachment[],
  }
  const env = {
    module, publishing: false, draftBusy: busy, blockedRef: blocked, submitAttempt,
    title: '清楚的标题', richContentToPlainText: () => '详细的正文文字', boardId: 'b1', richContent: {},
    publishMode: 'IMMEDIATE', scheduledLocal: '', expiryType: null, canScheduleNextDay: false, editPostId: undefined,
    setErrorMessage() {}, setPublishing() {}, setNotice() {}, setSubmitPending() {}, setDraftBlocked() {},
    saveTimer: { current: null }, sessionGenerationRef: { current: 3 }, mounted: { current: true },
    ...context, removedAttachments: { current: new Set() },
    setAttachments: (fn: (items: Attachment[]) => Attachment[]) => { env.attachments = fn(env.attachments) },
    uploadingAttachments: { current: new Set() }, removeExtractedFiles() {}, removeTemporaryFiles() {},
    uploadOne: async () => assert.fail('text-only publish must not upload the removed failed image'), draftProtocol: { current: 'v2' },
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
  }
  runInNewContext(script, env)
  module.exports.removeImage('failed-img')
  assert.equal(env.attachments.length, 0)
  await module.exports.publish()
  busy.current = false
  blocked.current = true
  await module.exports.publish()
  assert.equal(saved, 0)
  assert.equal(attempts.length, 0)
  blocked.current = false
  await module.exports.publish()
  await module.exports.publish()
  assert.equal(lookup, 0)
  await module.exports.publish()
  assert.deepEqual(routes, [])
  await module.exports.publish()
  assert.equal((attempts[0] as { payload: { imageUrls: unknown[] } }).payload.imageUrls.length, 0)
  assert.equal(saved, 1)
  assert.equal(lookup, 2)
  assert.ok(attempts.every(attempt => attempt === attempts[0]))
  assert.deepEqual(routes, ['/post/post1'])
  assert.equal(submitAttempt.current, null)
})
