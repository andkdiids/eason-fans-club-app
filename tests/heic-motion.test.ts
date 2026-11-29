import assert from 'node:assert/strict'
import test from 'node:test'
import { findHeicMotionRange } from '../src/lib/heic-motion'

function box(type: string, bytes: Uint8Array) {
  const result = new Uint8Array(8 + bytes.length)
  new DataView(result.buffer).setUint32(0, result.length)
  result.set([...type].map(char => char.charCodeAt(0)), 4)
  result.set(bytes, 8)
  return result
}

function join(...parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) { result.set(part, offset); offset += part.length }
  return result
}

test('HEIC motion photo only accepts a bounded final mpvd containing an MP4 header', () => {
  const still = box('ftyp', new Uint8Array([104, 101, 105, 99, 0, 0, 0, 0]))
  const video = box('ftyp', new Uint8Array([105, 115, 111, 109, 0, 0, 0, 0]))
  const file = join(still, box('mpvd', video))
  const read = (offset: number, length: number) => file.slice(offset, offset + length)
  assert.deepEqual(findHeicMotionRange(file.length, read), { coverLength: still.length, videoStart: still.length + 8, videoLength: video.length })
  assert.equal(findHeicMotionRange(still.length, (offset, length) => still.slice(offset, offset + length)), null)
  const malformed = join(still, box('mpvd', new Uint8Array(16)))
  assert.throws(() => findHeicMotionRange(malformed.length, (offset, length) => malformed.slice(offset, offset + length)), /HEIC_INVALID_MOTION_VIDEO/)
  assert.throws(() => findHeicMotionRange(file.length - 1, read), /HEIC_INVALID_BOX/)
})
