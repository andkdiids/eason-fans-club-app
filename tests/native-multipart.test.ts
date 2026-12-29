import assert from 'node:assert/strict'
import test from 'node:test'
import { appendNativeMultipartFile } from '../src/lib/native-multipart'

function collectParts() {
  const parts: { key: string; value: Record<string, unknown> }[] = []
  const form = { append(key: string, value: Record<string, unknown>) { parts.push({ key, value }) } } as unknown as FormData
  return { form, parts }
}

test('native multipart preserves RN URI/name/MIME while exposing lazy Expo bytes', () => {
  const { form, parts } = collectParts()
  appendNativeMultipartFile(form, 'file', 'file:///fixture/source.png', ' cover.png ', ' image/png ')
  assert.equal(parts.length, 1)
  assert.equal(parts[0].key, 'file')
  assert.deepEqual({ ...parts[0].value }, { uri: 'file:///fixture/source.png', name: 'cover.png', type: 'image/png' })
  const reader = Object.getOwnPropertyDescriptor(parts[0].value, 'bytes')
  assert.equal(typeof reader?.value, 'function')
  assert.equal(reader?.enumerable, false)
  assert.equal(reader?.writable, false)
  // The actual SDK byte reader and sent multipart content are separately exercised on Android.
})

test('multiple concert files preserve ordering and independent metadata', () => {
  const { form, parts } = collectParts()
  appendNativeMultipartFile(form, 'files', 'file:///fixture/one.png', 'one.png', 'image/png')
  appendNativeMultipartFile(form, 'files', 'file:///fixture/two.jpg', 'two.jpg', 'image/jpeg')
  assert.deepEqual(parts.map(({ key, value }) => [key, value.uri, value.name, value.type]), [
    ['files', 'file:///fixture/one.png', 'one.png', 'image/png'],
    ['files', 'file:///fixture/two.jpg', 'two.jpg', 'image/jpeg'],
  ])
  assert.notEqual(parts[0].value.bytes, parts[1].value.bytes)
})

test('invalid upload metadata is rejected before multipart append', () => {
  const { form, parts } = collectParts()
  for (const [name, type] of [['', 'image/png'], ['x\r\ny.png','image/png'], ['x.png', 'image/png\r\nX-Hdr: injected'], ['x.png','not-a-mime']]) {
    assert.throws(() => appendNativeMultipartFile(form, 'file', 'file:///fixture/source.png', name, type), /Invalid upload metadata/)
  }
  assert.equal(parts.length, 0)
})
