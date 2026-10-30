import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {
  ACTIVE_TASK_CODES,
  ACTIVE_TASK_NAVIGATION,
  ACTIVE_TASK_TOTAL,
  CLICKABLE_TASK_TOTAL,
  INVALID_ROUTE_COUNT,
  PASSIVE_TASK_TOTAL,
  TASK_NAVIGATION_ROUTE_ALLOWLIST,
  getMobileTaskRoute,
  resolveTaskNavigation,
} from '../src/lib/active-ui'

const root = process.cwd()
const routeFile = (route: string) => {
  const relative = `app${route}`
  return [path.join(root, `${relative}.tsx`), path.join(root, relative, 'index.tsx')].some(existsSync)
}

test('the navigation registry covers all current Active task codes without empty routes', () => {
  assert.equal(ACTIVE_TASK_TOTAL, 34)
  assert.equal(CLICKABLE_TASK_TOTAL, 26)
  assert.equal(PASSIVE_TASK_TOTAL, 11)
  assert.equal(INVALID_ROUTE_COUNT, 0)
  assert.deepEqual(Object.keys(ACTIVE_TASK_NAVIGATION).sort(), [...ACTIVE_TASK_CODES].sort())

  for (const code of ACTIVE_TASK_CODES) {
    const navigation = resolveTaskNavigation(code)
    if (!navigation.clickable) {
      assert.equal(getMobileTaskRoute(code), undefined)
      continue
    }
    assert.ok(navigation.route.trim())
    assert.ok(TASK_NAVIGATION_ROUTE_ALLOWLIST.includes(navigation.route))
    assert.ok(routeFile(navigation.route), `${code} points to an Expo Router file: ${navigation.route}`)
    assert.doesNotMatch(navigation.route, /undefined|null|^ecfc:\/\//i)
    assert.equal(getMobileTaskRoute(code), navigation.route)
  }
})

test('unknown and malformed task codes remain non-navigable', () => {
  for (const code of ['', 'undefined', 'null', '__proto__', 'constructor', 'ecfc:///']) {
    const navigation = resolveTaskNavigation(code)
    assert.equal(navigation.clickable, false, code)
    assert.equal(navigation.route, null, code)
    assert.equal(getMobileTaskRoute(code), undefined, code)
  }
})

test('task taps are guarded by the allowlisted resolver before Expo Router navigation', () => {
  const source = readFileSync(path.join(root, 'src/components/ActiveSyndromeOverlay.tsx'), 'utf8')
  const callbackStart = source.indexOf('const goToTask = useCallback')
  const callbackEnd = source.indexOf('const handleQuickAccess', callbackStart)
  assert.ok(callbackStart >= 0 && callbackEnd > callbackStart)
  const callback = source.slice(callbackStart, callbackEnd)
  assert.ok(callback.indexOf('if (!navigation.clickable) return') < callback.indexOf('router.push('))
  assert.doesNotMatch(callback, /task\.(?:href|target|route|pathname)|ecfc:\/\//)
})
