import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import ts from 'typescript'
import { hasNativeAdminAccess } from '../src/lib/admin-access'

test('only authenticated accounts with server post scope get the fifth panel, and grants are session-bound', async t => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const source = readFileSync(new URL('../src/components/usePostReviewAccess.ts', import.meta.url), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  let auth = { user: { id: 'ordinary' }, status: 'authenticated', authReady: true, sessionGeneration: 1 }
  let enabled = false
  let scopes: string[] = []
  let fail = false
  let calls = 0
  let refresh: (() => void) | undefined
  const imports: Record<string, unknown> = {
    react: React,
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    'expo-router': { useFocusEffect: (effect: React.EffectCallback) => React.useEffect(effect, [effect]) },
    '@/src/api/admin-center': { adminCenterApi: { capabilities: async () => {
      calls++
      if (fail) throw new Error('unavailable')
      return [{ id: 'posts', available: true, scopes }]
    } } },
    '@/src/api/ecenter': { ecenterApi: { list: async () => enabled ? [{ featureKey: 'ADMIN', requiresAdmin: true }] : [] } },
    '@/src/auth/AuthProvider': { useAuth: () => auth },
    '@/src/lib/admin-access': { hasNativeAdminAccess },
  }
  const module = { exports: {} as { usePostReviewAccess: () => { scope: string | null; layoutHasReviews: boolean; layoutReady: boolean; revoke: () => void } } }
  runInNewContext(js, {
    module, exports: module.exports, require: (name: string) => imports[name],
    setInterval: (callback: () => void) => { refresh = callback; return 1 }, clearInterval: () => {},
  })
  const renders: (string | null)[] = []
  function Probe() {
    const access = module.exports.usePostReviewAccess()
    renders.push(access.scope)
    return React.createElement('view', { scope: access.scope, layout: access.layoutHasReviews, ready: access.layoutReady })
  }
  let tree!: Renderer.ReactTestRenderer
  await act(async () => { tree = Renderer.create(React.createElement(Probe)) })
  t.after(async () => { await act(async () => tree.unmount()) })
  const scopesSeen = () => renders.at(-1)
  assert.equal(scopesSeen(), null)
  assert.equal(calls, 0)
  enabled = true
  scopes = ['reply_manage']
  await act(async () => refresh?.())
  assert.equal(scopesSeen(), null)
  assert.equal(calls, 1)
  scopes = ['post_manage']
  await act(async () => refresh?.())
  assert.equal(scopesSeen(), 'ordinary:1')
  assert.equal(tree.root.findByType('view').props.layout, true)
  fail = true
  await act(async () => refresh?.())
  assert.equal(scopesSeen(), null)
  fail = false
  await act(async () => refresh?.())
  assert.equal(scopesSeen(), 'ordinary:1')
  assert.equal(tree.root.findByType('view').props.layout, true)
  auth = { ...auth, user: { id: 'different' }, sessionGeneration: 2 }
  enabled = false
  const before = renders.length
  await act(async () => tree.update(React.createElement(Probe)))
  assert.ok(renders.length > before)
  assert.ok(renders.slice(before).every(value => value === null))
  assert.equal(tree.root.findByType('view').props.layout, false)
})
