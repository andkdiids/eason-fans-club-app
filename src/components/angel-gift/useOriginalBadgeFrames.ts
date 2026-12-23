import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { Skia, type SkAnimatedImage, type SkImage } from '@shopify/react-native-skia'
import { useFrameCallback, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { advanceOriginalBadgeFrame } from '@/src/lib/original-badge-frame-clock'

/** Native codec owns the encoded repetition count, disposal and original pixel data.
 * Do not use Skia's stock hook: it uses the first frame duration for every frame.
 */
export function useOriginalBadgeFrames(uri: string) {
  const [decoder, setDecoder] = useState<SkAnimatedImage | null>(null)
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive')
  const frame = useSharedValue<SkImage | null>(null)
  const deadline = useSharedValue(-1)
  const finished = useSharedValue(false)
  const stopRef = useRef<() => void>(() => undefined)
  const stop = useCallback(() => stopRef.current(), [])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'))
    return () => subscription.remove()
  }, [])

  useEffect(() => {
    let active = true
    let owned: SkAnimatedImage | null = null
    void Skia.Data.fromURI(uri).then(data => {
      try {
        owned = Skia.AnimatedImage.MakeAnimatedImageFromEncoded(data)
        if (active && owned) setDecoder(owned)
        else owned?.dispose()
      } finally { data.dispose() }
    }).catch(() => undefined)
    // Do not dispose a decoder synchronously while its UI callback may still be
    // drawing; the JSI host object is released with the last retained reference.
    return () => { active = false }
  }, [uri])

  const callback = useFrameCallback(info => {
    'worklet'
    if (!decoder || finished.value) return
    advanceOriginalBadgeFrame(decoder, info.timestamp, frame, deadline, finished)
    if (finished.value) scheduleOnRN(stop)
  }, false)

  useEffect(() => {
    deadline.set(-1)
    stopRef.current = () => callback.setActive(false)
    callback.setActive(Boolean(decoder && foreground && !finished.get()))
    return () => callback.setActive(false)
  }, [callback, deadline, decoder, finished, foreground])

  return frame
}