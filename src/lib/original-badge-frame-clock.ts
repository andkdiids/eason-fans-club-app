type Frame = { dispose(): void }
type Decoder<T extends Frame> = {
  currentFrameDuration(): number
  getCurrentFrame(): T | null
  decodeNextFrame(): number
}
type Value<T> = { value: T }

/** Worklet called by the actual preview renderer, using native codec duration
 * and native end-of-repetition sentinel. One frame per display opportunity.
 */
export function advanceOriginalBadgeFrame<T extends Frame>(
  decoder: Decoder<T>, timestamp: number, frame: Value<T | null>, deadline: Value<number>, finished: Value<boolean>,
) {
  'worklet'
  if (finished.value) return
  if (deadline.value < 0) {
    const first = decoder.getCurrentFrame()
    if (!first) { finished.value = true; return }
    if (!frame.value) frame.value = first
    else first.dispose()
    deadline.value = timestamp + Math.max(0, decoder.currentFrameDuration())
    return
  }
  if (timestamp < deadline.value) return
  if (decoder.decodeNextFrame() < 0) { finished.value = true; return }
  const next = decoder.getCurrentFrame()
  if (!next) { finished.value = true; return }
  const old = frame.value
  frame.value = next
  old?.dispose()
  deadline.value = Math.max(timestamp, deadline.value + Math.max(0, decoder.currentFrameDuration()))
}