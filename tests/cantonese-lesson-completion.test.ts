import assert from 'node:assert/strict'
import test from 'node:test'
import { LessonCompletionGate } from '../src/features/cantonese/lesson-completion-gate'
import { readFileSync } from 'node:fs'

test('CANTONESE_COMPLETION_SUCCESS_ONLY_SUBMITS_ONCE', async () => {
  const gate = new LessonCompletionGate()
  let saves = 0
  assert.equal(await gate.run(async () => { saves += 1 }), 'saved')
  assert.equal(await gate.run(async () => { saves += 1 }), 'already-saved')
  assert.equal(gate.isSaved(), true)
  assert.equal(saves, 1)
})

test('CANTONESE_COMPLETION_RAPID_TAPS_COALESCE', async () => {
  const gate = new LessonCompletionGate()
  let saves = 0
  let release!: () => void
  const pendingSave = new Promise<void>((resolve) => { release = resolve })
  const first = gate.run(async () => { saves += 1; await pendingSave })
  const second = gate.run(async () => { saves += 1 })
  release()
  assert.deepEqual(await Promise.all([first, second]), ['saved', 'already-saved'])
  assert.equal(saves, 1)
})

test('CANTONESE_COMPLETION_FAILURE_CAN_RETRY_WITHOUT_PERMANENT_LOCK', async () => {
  const gate = new LessonCompletionGate()
  let saves = 0
  await assert.rejects(gate.run(async () => { saves += 1; throw new Error('storage unavailable') }))
  assert.equal(gate.isSaved(), false)
  assert.equal(await gate.run(async () => { saves += 1 }), 'saved')
  assert.equal(saves, 2)
})

test('CANTONESE_COMPLETION_UI_UNLOCKS_ON_SETTLE_AND_GUARDS_UNMOUNT', () => {
  const lesson = readFileSync('app/cantonese/lesson/[lessonId].tsx', 'utf8')
  const result = readFileSync('app/cantonese/result.tsx', 'utf8')
  assert.match(lesson, /finally\s*\{\s*finishLock\.current = false/u)
  assert.match(lesson, /if \(!screenFocused\.current\) return/u)
  assert.match(lesson, /setPhase\('saving'\)/u)
  assert.match(lesson, /重试保存结果/u)
  assert.match(lesson, /onBack=\{\(\) => router\.back\(\)\}/u)
  assert.match(result, /nextUnlockedLesson/u)
  assert.doesNotMatch(result, /completeLesson\(/u)
})
