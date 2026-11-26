import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import { ActiveTaskPressTarget, type ActiveTaskPressableProps } from '../src/components/ActiveTaskPressTarget'
import { createTaskPressHandler, dispatchTaskNavigation } from '../src/lib/active-ui'

function TestPressable({ children, onPress, testID }: ActiveTaskPressableProps) {
  return React.createElement('button', { onClick: onPress, 'data-testid': testID }, children)
}

test('rendered post reply, like and share task presses select the existing plaza tab', async () => {
  const pushes: string[] = []
  const tabs: string[] = []
  const external: string[] = []
  const tasks = [
    { code: 'DAILY_COMMENT', title: '回复帖子', actionHref: '/forum', completed: false },
    { code: 'POST_LIKE_ACTIVE', title: '帖子点赞', actionHref: '/forum', completed: false },
    { code: 'CONTENT_SHARE_ACTIVE', title: '分享帖子', actionHref: '/forum', completed: false },
  ] as const
  const trees: TestRenderer.ReactTestRenderer[] = []

  for (const task of tasks) {
    const handlePress = createTaskPressHandler(task, (selected) => {
      assert.equal(dispatchTaskNavigation(selected, {
        push: (href) => { pushes.push(href) },
        selectTab: (name) => { tabs.push(name) },
        openExternal: (url) => { external.push(url) },
      }), true)
    })
    assert.ok(handlePress)
    let tree!: TestRenderer.ReactTestRenderer
    await act(async () => {
      tree = TestRenderer.create(React.createElement(
        ActiveTaskPressTarget,
        {
          PressableComponent: TestPressable,
          accessibilityLabel: `${task.title}，未开始`,
          onPress: handlePress,
          testID: `active-task-${task.code}`,
        },
        task.title,
      ))
    })
    trees.push(tree)
    const pressable = tree.root.findByProps({ 'data-testid': `active-task-${task.code}` })
    await act(async () => pressable.props.onClick())
  }

  assert.deepEqual(pushes, [])
  assert.deepEqual(tabs, ['index', 'index', 'index'])
  assert.deepEqual(external, [])
  assert.ok(pushes.every((href) => href !== 'ecfc:///'))
  assert.ok(external.every((url) => url !== 'ecfc:///'))

  const source = readFileSync(new URL('../src/components/ActiveSyndromeOverlay.tsx', import.meta.url), 'utf8')
  const primitives = readFileSync(new URL('../src/components/active/ActiveTaskPrimitives.tsx', import.meta.url), 'utf8')
  const tabsLayout = readFileSync(new URL('../app/(tabs)/_layout.tsx', import.meta.url), 'utf8')
  assert.equal(existsSync(new URL('../app/(tabs)/index.tsx', import.meta.url)), true)
  assert.match(tabsLayout, /<Tabs\.Screen name="index"/)
  assert.match(primitives, /testID=\{`active-task-\$\{task\.code\}`\}/)
  assert.match(primitives, /createTaskPressHandler\(first, onTaskPress\)/)
  assert.match(source, /useNavigation\('\/\(tabs\)'\) as \{ jumpTo: \(name: string\) => void \}/)
  assert.match(source, /selectTab: \(name\) => .*tabsNavigation[\s\S]*\.jumpTo\(name\)/)
  assert.doesNotMatch(source, /router\.push\(['"]\/\(tabs\)\/index/)
  for (const tree of trees) await act(async () => tree.unmount())
})
