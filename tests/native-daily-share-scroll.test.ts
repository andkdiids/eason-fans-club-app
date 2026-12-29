import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { capturePostShareTask, completePostShareTask } from '../src/lib/post-share-task'

const target = { kind: 'post' as const, postId: 'test-post-123', title: 'Test' }

test('native post share uses existing authenticated, daily-idempotent endpoint and does not credit a stale account', async () => {
  let generation = 1
  let token: string | null = 'synthetic-account-a'
  let calls = 0
  const client = {
    getSessionGeneration: () => generation,
    getAccessToken: () => token,
    async post<T>(path: string, body: unknown, options: { authenticated: true }): Promise<T> {
      calls++
      assert.equal(path, '/api/growth/actions/share')
      assert.deepEqual(body, { contentId: target.postId })
      assert.deepEqual(options, { authenticated: true })
      return { ok: true, awardedAmount: calls === 1 ? 2 : 0 } as T
    },
  }
  const task = capturePostShareTask(target, client)
  assert.deepEqual(task, { postId: target.postId, generation: 1 })
  assert.equal(await completePostShareTask(task, client), true)
  assert.equal(await completePostShareTask(task, client), true)
  assert.equal(calls, 2) // Server deduplicates by Beijing day, not client state.
  generation++
  token = 'synthetic-account-b'
  assert.equal(await completePostShareTask(task, client), false)
  assert.equal(calls, 2)
  token = null
  assert.equal(capturePostShareTask(target, client), null)
  assert.equal(capturePostShareTask({ kind: 'profile', uid: 1 }, client), null)
})

test('sharing tracking error does not re-send or credit the next account', async () => {
  const client = {
    getSessionGeneration: () => 9,
    getAccessToken: () => 'synthetic',
    async post<T>(): Promise<T> { throw Error('network') },
  }
  assert.equal(await completePostShareTask(capturePostShareTask(target, client), client), false)
})

test('today has a bounded vertical scroll inside the existing horizontal pager; contact credit follows successful send', () => {
  const today = readFileSync('src/components/active/ActiveTodayPanel.tsx', 'utf8')
  const overlay = readFileSync('src/components/ActiveSyndromeOverlay.tsx', 'utf8')
  const native = readFileSync('src/lib/global-share-native.ts', 'utf8')
  const contacts = readFileSync('src/components/active/ActiveContactsPanel.tsx', 'utf8')
  assert.match(today, /<ScrollView style=\{styles.viewport\} contentContainerStyle=\{styles.panel\} nestedScrollEnabled directionalLockEnabled/)
  assert.match(today, /viewport: \{ flex: 1, minHeight: 0 \}/)
  assert.match(overlay, /<HorizontalPager[\s\S]*?horizontal[\s\S]*?<ActiveTodayPanel/)
  assert.match(native, /if \(copied\) await completePostShareTask\(task\)/)
  assert.match(native, /if \(await module.shareTextLink[\s\S]*?\) await completePostShareTask\(task\)/)
  assert.match(contacts, /await directMessagesApi.sendText[\s\S]*?await completePostShareTask/)
})