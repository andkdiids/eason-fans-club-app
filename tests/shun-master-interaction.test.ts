import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import ts from 'typescript'

const source = readFileSync(new URL('../app/shun-master.tsx', import.meta.url), 'utf8')
const code = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
} }).outputText

const colors = {
  background: '#FFFFFF', surface: '#FFFFFF', surfaceMuted: '#F7F7F7', text: '#171717',
  textMuted: '#737373', border: '#E5E7EB', accent: '#2F80C8', accentSoft: '#EEF5FA',
  danger: '#B33A3A', success: '#3C795B', overlay: 'rgba(0,0,0,0.15)', modalScrim: 'rgba(0,0,0,0.16)',
  mediaOverlayText: '#FFFFFF', mediaOverlayMuted: 'rgba(255,255,255,0.88)',
}

const baseRound = {
  id: 'round-1', amount: 2, recovered: 2, result: 'SUCCESS' as const, canCapture: true,
  createdAt: '2026-11-23T10:00:00Z', goldenUntil: '2026-11-23T10:10:00Z', person: { uid: 9, nickname: 'EF 9', avatarUrl: null },
  bonusAwarded: 0, hasLetter: false, hasCaptureLetter: false,
}
const person = (uid: number) => ({ uid, nickname: 'EF ' + uid, avatarUrl: null })
const motion = { duration: () => motion, reduceMotion: () => motion }

type Options = {
  record?: string
  letter?: string
  captureLetter?: string
  side?: string
  dark?: boolean
  reduced?: boolean
  mode?: number
  bonus?: number
  attemptTimeout?: boolean
  itemBox?: boolean
  letterCapturable?: boolean
  /** V6 window snapshot returned by GET /status. Omitted = pre-V6 (always open). */
  openHours?: {
    openHoursEnabled: boolean; openTime: string; closeTime: string
    label: string; open: boolean; nextOpenAt: string | null
  }
  /** The server refuses the take with SHUN_CLOSED, as it does at a boundary. */
  closedOnAttempt?: boolean
  roundOverride?: Record<string, unknown>
  letterFailures?: number
  deferLetter?: boolean
}

class MockApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

test('three attack items and exact target travel in one settlement and retry without changing the intent', async t => {
  const app = await renderScreen(t, { itemBox: true, attemptTimeout: true })
  await app.press('顺一手')
  const box = app.tree.root.findByType('treasure' as React.ElementType)
  const items = ['TARGET_FRIEND', 'DOUBLE_AMOUNT', 'EXTRA_SUSPECT']
  await act(async () => { box.props.onAttack(items, 'friend-test'); box.props.onAttack(items, 'friend-test') })
  assert.equal(app.calls.attempts.length, 1)
  assert.equal(app.tree.root.findByType('treasure' as React.ElementType).props.retryTake, true)
  await act(async () => box.props.onAttack([]))
  assert.equal(app.calls.attempts.length, 2)
  assert.equal(app.calls.attempts[0], app.calls.attempts[1])
  assert.deepEqual(app.calls.selections, [{ items, friendId: 'friend-test' }, { items, friendId: 'friend-test' }])
})

async function renderScreen(t: { after: (fn: () => Promise<void>) => void }, options: Options = {}) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const calls = {
    selections: [] as unknown[],
    attempts: [] as string[], notifies: [] as string[], letters: [] as [string, string][],
    captureNotifies: [] as string[], captureLetters: [] as [string, string][],
    starts: [] as string[], guesses: [] as unknown[][], letterReads: [] as string[], captureLetterReads: [] as string[],
    optOuts: 0, statusReads: 0,
  }
  const pages: { side: string; range: string; cursor?: string; windowAt?: string; record?: string }[] = []
  let remaining = 2
  let balance = 10
  let enabled = true
  let optedOut = false
  let attemptCalls = 0
  let id = 0
  // The window only changes when the test simulates a boundary crossing.
  const closedHours = {
    openHoursEnabled: true, openTime: '10:00', closeTime: '22:00',
    label: '10:00–22:00', open: false, nextOpenAt: '2026-11-26T02:00:00.000Z',
  }
  let openHours = options.openHours
  let letterFailures = options.letterFailures ?? 0
  let finishLetter: (() => void) | undefined
  const round = { ...baseRound, bonusAwarded: options.bonus ?? 0, ...options.roundOverride }
  const modules: Record<string, unknown> = {
    react: React,
    'react/jsx-runtime': await import('react/jsx-runtime'),
    'expo-router': {
      useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]),
      useLocalSearchParams: () => ({ record: options.record, side: options.side, letter: options.letter, captureLetter: options.captureLetter }),
      useRouter: () => ({ push: () => undefined, replace: () => undefined }),
      Stack: { Screen: () => null },
    },
    'expo-secure-store': { getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined },
    '@/src/auth/AuthProvider': { useAuth: () => ({ user: { id: 'synthetic-account' } }) },
    '@/src/components/shun-master/ShunTreasureBox': { ShunTreasureBox: 'treasure' },
    'expo-crypto': { randomUUID: () => 'request-' + ++id },
    'react-native': {
      StyleSheet: { create: (value: object) => value, absoluteFill: {} },
      AppState: { addEventListener: () => ({ remove() {} }) },
      ActivityIndicator: 'activity',
      FlatList: ({ data, ListHeaderComponent, ListFooterComponent, ListEmptyComponent, renderItem }: {
        data: { id: string }[]
        ListHeaderComponent: React.ReactNode
        ListFooterComponent: React.ReactNode
        ListEmptyComponent: React.ReactNode
        renderItem: (info: { item: { id: string }; index: number }) => React.ReactNode
      }) => React.createElement(React.Fragment, null,
        ListHeaderComponent,
        data.length
          ? data.map((item, index) => React.createElement(React.Fragment, { key: item.id }, renderItem({ item, index })))
          : ListEmptyComponent,
        ListFooterComponent),
      Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => visible ? children : null,
      Pressable: 'button', Text: 'text', View: 'view',
      TextInput: ({ onChangeText, value, ...rest }: { onChangeText: (value: string) => void; value: string }) =>
        React.createElement('input', { ...rest, value, onChangeText }),
    },
    'react-native-reanimated': {
      __esModule: true, default: { View: 'animated' },
      FadeIn: motion, FadeOut: motion, ZoomIn: motion,
      ReduceMotion: { System: 'system' },
      useReducedMotion: () => options.reduced,
      useSharedValue: (value: number) => React.useRef({ value }).current,
      useAnimatedStyle: (make: () => object) => make(),
      withSequence: () => 0, withTiming: () => 0,
    },
    'react-native-svg': { SvgXml: () => null },
    '@/src/theme': { useAppTheme: () => ({ isDark: options.dark, colors, spacing: {}, typography: {}, radius: {} }) },
    '@/src/api/client': {
      ApiError: MockApiError,
      apiClient: { getSessionGeneration: () => 1 },
      getUserFacingErrorMessage: (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback,
    },
    '@/src/api/shun-master': {
      SHUN_LETTER_MAX_LENGTH: 60,
      shunMasterApi: {
        box: async () => options.itemBox ? {
          enabled: true, total: 3, attackCombos: [{ codes: ['TARGET_FRIEND', 'DOUBLE_AMOUNT', 'EXTRA_SUSPECT'], effects: ['服务端组合说明'] }],
          items: ['TARGET_FRIEND', 'DOUBLE_AMOUNT', 'EXTRA_SUSPECT'].map(code => ({ code, enabled: true, available: 1, pending: 0 })),
        } : { enabled: false },
        status: async () => {
          calls.statusReads += 1
          return { enabled, optedOut, balance, remaining, received: 0, attempts: 7, victimCap: 4, goldenMinutes: 10,
            ...(openHours ? { openHours } : {}), serverNow: '2026-11-26T01:30:00.000Z' }
        },
        records: async (request: { side: string; range: string; cursor?: string; windowAt?: string; record?: string }) => {
          pages.push(request)
          return { records: [], focused: request.record ? round : null, nextCursor: request.cursor ? null : 'next', windowAt: 'snapshot' }
        },
        attempt: async (requestId: string, selection: unknown) => {
          calls.attempts.push(requestId)
          calls.selections.push(JSON.parse(JSON.stringify(selection)))
          attemptCalls += 1
          if (options.closedOnAttempt) {
            // A boundary crossed between the status snapshot and the take.
            openHours = closedHours
            throw new MockApiError(409, 'SHUN_CLOSED', '顺大师已加入早睡联盟，正在休息中，请在早上 10:00 后再来！')
          }
          if (options.attemptTimeout && attemptCalls === 1) {
            remaining -= 1
            balance = 12
            throw new Error('Response timed out after settlement')
          }
          remaining = Math.max(0, remaining - 1)
          balance += 2
          return round
        },
        notify: async (roundId: string) => { calls.notifies.push(roundId); return { status: 'SENT_PLAIN' } },
        sendLetter: async (roundId: string, message: string) => { calls.letters.push([roundId, message]); if (letterFailures-- > 0) throw new Error('隔离断网：请重试'); if (options.deferLetter) await new Promise<void>(resolve => { finishLetter = resolve }); return { status: 'SENT_LETTER' } },
        captureNotify: async (roundId: string) => { calls.captureNotifies.push(roundId); return { status: 'SENT_PLAIN' } },
        sendCaptureLetter: async (roundId: string, message: string) => { calls.captureLetters.push([roundId, message]); return { status: 'SENT_LETTER' } },
        startCapture: async (roundId: string) => {
          calls.starts.push(roundId)
          return { mode: options.mode ?? 2, candidates: Array.from({ length: options.mode ?? 2 }, (_, index) => ({ ...person(index + 1), avatarUrl: index === 0 ? 'https://example.invalid/ef.png' : null })) }
        },
        guess: async (...args: unknown[]) => { calls.guesses.push(args); return { record: round } },
        letter: async (roundId: string) => {
          calls.letterReads.push(roundId)
          return { id: 'letter-1', roundId, content: '你好呀', createdAt: '2026-11-23T10:05:00Z', isRead: true,
            captured: false, capturable: options.letterCapturable !== false, result: null, goldenUntil: '', amount: 2 }
        },
        captureLetter: async (roundId: string) => {
          calls.captureLetterReads.push(roundId)
          return { id: 'capture-letter-1', roundId, content: '抓到你啦', createdAt: '2026-11-23T10:05:00Z', isRead: true,
            person: person(9), recovered: 2, bonus: 0 }
        },
        optOut: async () => { calls.optOuts += 1; optedOut = true; return { optedOut: true } },
      },
    },
    '@/src/components/Avatar': { Avatar: 'avatar' },
    '@/src/components/shun-master/ShunLetterSendAnimation': {
      SHUN_LETTER_ANIMATION_MS: 1500,
      ShunLetterSendAnimation: ({ visible, onDone }: { visible: boolean; onDone: () => void }) => visible
        ? React.createElement('button', { onPress: onDone }, React.createElement('text', null, '跳过动画'))
        : null,
    },
    '@/src/components/shun-master/art': { logo: '<svg/>', armArt: '<svg/>', bodyArt: '<svg/>' },
  }
  const module = { exports: {} as { default: React.ComponentType } }
  runInNewContext(code, {
    module, exports: module.exports, setInterval, clearInterval, setTimeout, clearTimeout,
    require: (name: string) => {
      assert.ok(Object.hasOwn(modules, name), 'Unexpected test module ' + name)
      return modules[name]
    },
  })
  let tree!: TestRenderer.ReactTestRenderer
  await act(async () => { tree = TestRenderer.create(React.createElement(module.exports.default)) })
  t.after(async () => { await act(async () => tree.unmount()) })

  const button = (title: string) => {
    const match = tree.root.findAllByType('button' as React.ElementType).find(node => {
      const text = node.findAllByType('text' as React.ElementType)[0]
      return text && JSON.stringify(text.children).includes(title)
    })
    assert.ok(match, 'missing button ' + title)
    return match
  }
  const press = async (title: string, twice = false) => {
    const node = button(title)
    assert.notEqual(node.props.disabled, true, title)
    await act(async () => { node.props.onPress(); if (twice) node.props.onPress() })
  }
  const type = async (value: string) => {
    const input = tree.root.findAllByType('input' as React.ElementType)[0]
    assert.ok(input, 'missing input')
    await act(async () => { input.props.onChangeText(value) })
  }
  // Concatenate every rendered text node so interpolated values ('+', 2) match.
  const hasText = (text: string) => tree.root
    .findAllByType('text' as React.ElementType)
    .map(node => node.children.map(child => typeof child === 'string' || typeof child === 'number' ? String(child) : '').join(''))
    .some(value => value.includes(text))
  return {
    tree, button, press, type, hasText, calls, pages,
    finishLetter: () => act(async () => { assert.ok(finishLetter); finishLetter() }),
    rerender: () => act(async () => tree.update(React.createElement(module.exports.default))),
    closeGame: () => { enabled = false },
  }
}

test('double press sends one attempt and a timed-out settled attempt replays the same id', async t => {
  const screen = await renderScreen(t, { attemptTimeout: true })
  await screen.press('顺一手', true)
  assert.deepEqual(screen.calls.attempts, ['request-1'])
  await screen.press('重试顺取', true)
  assert.deepEqual(screen.calls.attempts, ['request-1', 'request-1'])
  assert.ok(screen.hasText('顺走啦！'))
})

test('no letter sends the ordinary notice exactly once', async t => {
  const screen = await renderScreen(t)
  await screen.press('顺一手')
  await screen.press('不留言')
  assert.deepEqual(screen.calls.notifies, ['round-1'])
  assert.equal(screen.calls.letters.length, 0)
  assert.ok(screen.hasText('已发送被顺通知。'))
})

test('anonymous letter is stored before the animation and never twice', async t => {
  const screen = await renderScreen(t)
  await screen.press('顺一手')
  await screen.press('给 TA 留句话')
  await screen.type('  今晚的挂号费我收下了  ')
  assert.ok(screen.hasText('/60'))
  await screen.press('寄出', true)
  assert.deepEqual(screen.calls.letters, [['round-1', '今晚的挂号费我收下了']])
  assert.ok(screen.hasText('跳过动画'))
  await screen.press('跳过动画', true)
  assert.ok(screen.hasText('留言已送达！'))
  assert.equal(screen.calls.letters.length, 1)
})

for (const mode of [2, 3]) {
  test('notification opens candidates once and the server result controls the reveal in mode ' + mode, async t => {
    const screen = await renderScreen(t, { record: 'round-1', mode, bonus: 2 })
    assert.deepEqual(screen.calls.starts, ['round-1'])
    assert.ok(screen.hasText('调查 · ' + mode + ' 选一'))
    await screen.rerender()
    assert.deepEqual(screen.calls.starts, ['round-1'])
    await screen.press('EF ' + mode, true)
    assert.deepEqual(screen.calls.guesses, [['round-1', mode, mode]])
    assert.ok(screen.hasText('抓到你啦！'))
    assert.ok(screen.hasText('追回 2 挂号费'))
    assert.ok(screen.hasText('意外惊喜！🎉'))
    assert.ok(screen.hasText('额外获得 2 挂号费！'))
  })
}

test('candidate cards use the shared avatar for both URLs and missing images', async t => {
  const screen = await renderScreen(t, { record: 'round-1', side: 'in' })
  const avatars = screen.tree.root.findAllByType('avatar' as React.ElementType)
  assert.equal(avatars.length, 2)
  assert.equal(avatars[0].props.uri, 'https://example.invalid/ef.png')
  assert.equal(avatars[1].props.uri, null)
  assert.equal(avatars[1].props.label, 'EF 2')
})
test('capture counter note reuses the shared animation after the server confirms', async t => {
  const screen = await renderScreen(t, { record: 'round-1', mode: 2 })
  await screen.press('EF 2')
  await screen.press('给 TA 留句话')
  await screen.type('抓到你啦，下次小心')
  await screen.press('寄出')
  assert.deepEqual(screen.calls.captureLetters, [['round-1', '抓到你啦，下次小心']])
  assert.ok(screen.hasText('跳过动画'))
  await screen.press('跳过动画')
  assert.ok(screen.hasText('留言已送达！'))
})

test('a letter notification opens the letter instead of the suspect picker', async t => {
  const screen = await renderScreen(t, { record: 'round-1', letter: '1' })
  assert.deepEqual(screen.calls.letterReads, ['round-1'])
  assert.deepEqual(screen.calls.starts, [])
  assert.ok(screen.hasText('一封来自神秘 EF 的信'))
  assert.ok(screen.hasText('你好呀'))
  await screen.press('立即调查')
  assert.deepEqual(screen.calls.starts, ['round-1'])
})

test('a capture-letter notification opens the signed note instead of the picker', async t => {
  const screen = await renderScreen(t, { record: 'round-1', side: 'out', captureLetter: '1' })
  assert.deepEqual(screen.calls.captureLetterReads, ['round-1'])
  assert.deepEqual(screen.calls.starts, [])
  assert.ok(screen.hasText('抓获你的这位 EF 留言了'))
  assert.ok(screen.hasText('抓到你啦'))
  await screen.press('查看调查结果')
  assert.deepEqual(screen.calls.starts, ['round-1'])
})

test('permanent opt-out needs the acknowledgement and then blocks further takes', async t => {
  const screen = await renderScreen(t)
  await screen.press('玩法说明')
  await screen.press('永久退出顺大师')
  assert.equal(screen.button('确认永久退出').props.disabled, true)
  await screen.press('我已了解，永久退出后无法重新加入。')
  await screen.press('确认永久退出')
  assert.equal(screen.calls.optOuts, 1)
  assert.ok(screen.hasText('你已永久退出顺大师'))
  assert.equal(screen.button('已退出顺大师').props.disabled, true)
})

test('filter restarts records and pagination keeps the server snapshot through the end', async t => {
  const screen = await renderScreen(t)
  await screen.press('昨天')
  assert.equal(screen.pages.at(-1)?.range, 'yesterday')
  await screen.press('加载更多')
  assert.equal(screen.pages.at(-1)?.cursor, 'next')
  assert.equal(screen.pages.at(-1)?.windowAt, 'snapshot')
  assert.equal(screen.hasText('加载更多'), false)
  screen.closeGame()
  await screen.press('今天')
  assert.equal(screen.pages.at(-1)?.cursor, undefined)
  assert.ok(screen.hasText('顺大师暂未开放'))
  assert.equal(screen.button('顺一手').props.disabled, true)
})

test('outside the daily window the take button rests and every time comes from the server window', async t => {
  const screen = await renderScreen(t, {
    openHours: {
      openHoursEnabled: true, openTime: '10:00', closeTime: '22:00',
      label: '10:00–22:00', open: false, nextOpenAt: '2026-11-26T02:00:00.000Z',
    },
  })
  const button = screen.button('休息中 💤')
  assert.equal(button.props.disabled, true)
  assert.ok(screen.hasText('顺大师已加入早睡联盟，正在休息中 💤'))
  assert.ok(screen.hasText('请在早上 10:00 后再来！'))
  assert.ok(screen.hasText('每日开放时间：10:00–22:00'))
  assert.equal(screen.calls.attempts.length, 0)
  await screen.press('玩法说明')
  assert.ok(screen.hasText('顺大师每日开放时间为 10:00–22:00（北京时间）'))
  // Records, investigation and the opt-out entry stay reachable while resting.
  assert.ok(screen.hasText('谁顺了我'))
  assert.ok(screen.hasText('永久退出顺大师'))
})

test('a SHUN_CLOSED rejection re-syncs the window and never opens the success card', async t => {
  const screen = await renderScreen(t, {
    openHours: {
      openHoursEnabled: true, openTime: '10:00', closeTime: '22:00',
      label: '10:00–22:00', open: true, nextOpenAt: null,
    },
    closedOnAttempt: true,
  })
  await screen.press('顺一手')
  assert.deepEqual(screen.calls.attempts, ['request-1'])
  assert.equal(screen.hasText('顺走啦！'), false)
  assert.ok(screen.hasText('顺大师已加入早睡联盟，正在休息中，请在早上 10:00 后再来！'))
  assert.ok(screen.hasText('休息中 💤'))
  assert.equal(screen.button('休息中 💤').props.disabled, true)
  assert.ok(screen.calls.statusReads >= 2, 'the closed snapshot is re-read from the server')
})

test('a disabled window reads as all-day open and keeps the take available', async t => {
  const screen = await renderScreen(t, {
    openHours: {
      openHoursEnabled: false, openTime: '10:00', closeTime: '22:00',
      label: '10:00–22:00', open: true, nextOpenAt: null,
    },
  })
  await screen.press('玩法说明')
  assert.ok(screen.hasText('顺大师当前全天开放'))
  await screen.press('顺一手')
  assert.deepEqual(screen.calls.attempts, ['request-1'])
  assert.ok(screen.hasText('顺走啦！'))
})

test('message draft survives returning to the same settled result and reopening compose', async t => {
  const app = await renderScreen(t)
  await app.press('顺一手')
  await app.press('给 TA 留句话')
  await app.type('中文 English 😀 保留草稿')
  await app.press('返回')
  assert.ok(app.hasText('顺走啦！'))
  await app.press('给 TA 留句话')
  assert.equal(app.tree.root.findByType('input' as React.ElementType).props.value, '中文 English 😀 保留草稿')
  assert.equal(app.calls.attempts.length, 1)
})

test('failed letter retains draft and round; retry does not repeat the settlement', async t => {
  const app = await renderScreen(t, { letterFailures: 1 })
  await app.press('顺一手')
  await app.press('给 TA 留句话')
  await app.type('断网重试 English 😀')
  await app.press('寄出', true)
  assert.equal(app.tree.root.findByType('input' as React.ElementType).props.value, '断网重试 English 😀')
  assert.ok(app.hasText('隔离断网：请重试'))
  await app.press('寄出', true)
  assert.deepEqual(app.calls.letters, [['round-1', '断网重试 English 😀'], ['round-1', '断网重试 English 😀']])
  assert.equal(app.calls.attempts.length, 1)
  assert.equal(app.calls.notifies.length, 0)
})

test('in-flight letter excludes repeated submission and premature completion', async t => {
  const app = await renderScreen(t, { deferLetter: true })
  await app.press('顺一手')
  await app.press('给 TA 留句话', true)
  await app.type('只有一笔留言')
  await app.press('寄出', true)
  assert.ok(app.hasText('正在寄出…'))
  assert.equal(app.calls.letters.length, 1)
  assert.equal(app.calls.attempts.length, 1)
  await app.finishLetter()
  assert.ok(app.hasText('跳过动画'))
  await app.press('跳过动画', true)
  assert.ok(app.hasText('留言已送达！'))
})

test('missing optional target profile does not break result-to-compose or send', async t => {
  for (const person of [null, { uid: 9 }, { uid: 9, nickname: null, avatarUrl: null }]) {
    const app = await renderScreen(t, { roundOverride: { person } })
    await app.press('顺一手')
    await app.press('给 TA 留句话')
    await app.type('目标资料缺失仍按顺取记录发信')
    await app.press('寄出')
    assert.deepEqual(app.calls.letters, [['round-1', '目标资料缺失仍按顺取记录发信']])
    assert.equal(app.calls.attempts.length, 1)
  }
})

test('30 isolated component cycles preserve settlement and message invariants', async t => {
  for (let i = 0; i < 30; i++) {
    const app = await renderScreen(t, { dark: i % 2 === 0, reduced: i % 3 === 0 })
    await app.press('顺一手', true)
    await app.press('给 TA 留句话', true)
    await app.type('第' + (i + 1) + '轮 English 😀')
    if (i % 3 === 0) {
      await app.press('返回')
      assert.ok(app.hasText('顺走啦！'))
      await app.press('不留言', true)
      assert.equal(app.calls.notifies.length, 1)
      assert.equal(app.calls.letters.length, 0)
    } else {
      await app.press('寄出', true)
      assert.equal(app.calls.letters.length, 1)
      await app.press('跳过动画', true)
      await app.press('完成', true)
    }
    assert.equal(app.calls.attempts.length, 1, 'exactly one settlement in cycle ' + (i + 1))
  }
})

test('capture letter draft also survives returning to its settled result', async t => {
  const app = await renderScreen(t, { record: 'round-1', mode: 2 })
  await app.press('EF 2')
  await app.press('给 TA 留句话')
  await app.type('抓捕留言 English 😀')
  await app.press('返回')
  await app.press('给 TA 留句话')
  assert.equal(app.tree.root.findByType('input' as React.ElementType).props.value, '抓捕留言 English 😀')
  assert.equal(app.calls.guesses.length, 1)
  assert.equal(app.calls.attempts.length, 0)
})

test('an unresolved send can settle after unmount without repeating any API operation', async t => {
  const app = await renderScreen(t, { deferLetter: true })
  await app.press('顺一手')
  await app.press('给 TA 留句话')
  await app.type('切走页面时发送仍只有一次')
  await app.press('寄出', true)
  await act(async () => app.tree.unmount())
  await app.finishLetter()
  assert.equal(app.calls.letters.length, 1)
  assert.equal(app.calls.attempts.length, 1)
  assert.equal(app.calls.notifies.length, 0)
})
