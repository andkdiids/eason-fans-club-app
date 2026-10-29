import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { INITIAL_FRAME_QUALITY, sampleFrameQuality } from '@/src/lib/angel-gift-material'

export function useAngelGiftMotion(drawing: boolean, reduced: boolean, obscured: boolean, overlayAnimated = false) {
  const [focused, setFocused] = useState(false)
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false) }, []))
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const [quality, setQuality] = useState(0)
  const clock = useSharedValue(0)
  const rotation = useSharedValue(0)
  const speed = useSharedValue(0.035)
  const charge = useSharedValue(0)
  const frameQuality = useSharedValue(INITIAL_FRAME_QUALITY)
  const active = focused && foreground && !obscured
  const overlayActive = focused && foreground && overlayAnimated

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'))
    return () => subscription.remove()
  }, [])
  useEffect(() => { charge.value = withTiming(drawing ? 1 : 0, { duration: reduced ? 0 : 650 }) }, [charge, drawing, reduced])
  const frames = useFrameCallback((frame) => {
    const ms = frame.timeSincePreviousFrame ?? 0
    if (ms <= 0 || ms > 150) return
    const dt = ms / 1000
    clock.value += dt
    // An active overlay needs its clock, but the hidden gallery/galaxy does not.
    if (!active) return
    const target = 0.035 + charge.value * 0.88
    speed.value += (target - speed.value) * (1 - Math.exp(-dt * 3))
    rotation.value += speed.value * dt
    const next = sampleFrameQuality(frameQuality.value, ms)
    if (next.level !== frameQuality.value.level) scheduleOnRN(setQuality, next.level)
    frameQuality.value = next
  }, false)
  useEffect(() => {
    frames.setActive((active || overlayActive) && !reduced)
    return () => frames.setActive(false)
  }, [active, frames, reduced, overlayActive])
  return { clock, rotation, charge, quality, active, foreground, sensorActive: focused && foreground }
}
