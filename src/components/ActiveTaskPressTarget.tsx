import React, { type ElementType, type ReactNode } from 'react'

export type ActiveTaskPressableProps = Readonly<{
  accessibilityRole: 'button'
  accessibilityLabel: string
  onPress: () => void
  style?: unknown
  testID?: string
  children?: ReactNode
}>

/** Shared press target used by the rendered active-task rows. */
export function ActiveTaskPressTarget({
  PressableComponent,
  accessibilityLabel,
  onPress,
  style,
  testID,
  children,
}: {
  PressableComponent: ElementType
  accessibilityLabel: string
  onPress: () => void
  style?: unknown
  testID?: string
  children?: ReactNode
}) {
  return React.createElement(
    PressableComponent,
    { accessibilityRole: 'button', accessibilityLabel, onPress, style, testID },
    children,
  )
}
