import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import { ActiveTaskPressTarget, type ActiveTaskPressableProps } from '../src/components/ActiveTaskPressTarget'
import { dispatchTaskNavigation } from '../src/lib/active-ui'

function TestPressable({ children, onPress, testID }: ActiveTaskPressableProps) {
  return React.createElement('button', { onClick: onPress, 'data-testid': testID }, children)
}

test('rendered daily check-in task press dispatches only the curated native route', async () => {
  const pushes: string[] = []
  const external: string[] = []
  const task = {
    code: 'DAILY_CHECKIN',
    title: '每日挂号',
    actionHref: '/checkin',
  }
  const handlePress = () => {
    dispatchTaskNavigation(task, {
      push: (href) => { pushes.push(href) },
      openExternal: (url) => { external.push(url) },
    })
  }

  let tree!: TestRenderer.ReactTestRenderer
  await act(async () => {
    tree = TestRenderer.create(React.createElement(
      ActiveTaskPressTarget,
      {
        PressableComponent: TestPressable,
        accessibilityLabel: '每日挂号，未开始',
        onPress: handlePress,
        testID: 'active-task-DAILY_CHECKIN',
      },
      '每日挂号',
    ))
  })

  const pressable = tree.root.findByProps({ 'data-testid': 'active-task-DAILY_CHECKIN' })
  await act(async () => pressable.props.onClick())

  assert.deepEqual(pushes, ['/checkin'])
  assert.deepEqual(external, [])
  assert.ok(pushes.every((href) => href !== 'ecfc:///'))
  assert.ok(external.every((url) => url !== 'ecfc:///'))
  await act(async () => tree.unmount())
})
