import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { readAppleStillIdentifier } from '../src/lib/apple-live-photo'
import * as probe from '../src/lib/live-photo-probe'

const source = readFileSync(new URL('../src/lib/live-photo-cover.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const identifier = '12345678-1234-1234-1234-123456789abc'

function harness(options: { sameUri?: boolean; failWrite?: boolean } = {}) {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(600_000, 0x55), Buffer.from([0xff, 0xd9])])
  const files = new Map<string, Uint8Array>([
    ['source.heic', Buffer.from('00000010667479706865696300000000', 'hex')],
    ['plain.jpg', jpeg],
  ])
  const events: string[] = []
  let counter = 0
  class TestFile {
    uri: string
    constructor(parent: string, name?: string) { this.uri = name ? `${parent}/${name}` : parent }
    get size() { return files.get(this.uri)?.length || 0 }
    get exists() { return files.has(this.uri) }
    create() { files.set(this.uri, new Uint8Array()) }
    delete() { files.delete(this.uri); events.push(`delete:${this.uri}`) }
    open() {
      let offset = 0
      const uri = this.uri
      return {
        readBytes(length: number) { const value = files.get(uri)!.slice(offset, offset + length); offset += value.length; return value },
        writeBytes(value: Uint8Array) {
          if (options.failWrite && offset > 0) throw new Error('disk full')
          files.set(uri, Buffer.concat([files.get(uri)!, value])); offset += value.length
        },
        close() { events.push(`close:${uri}`) },
      }
    }
  }
  const modules: Record<string, unknown> = {
    'expo-crypto': { randomUUID: () => `id-${++counter}` },
    'expo-file-system': { File: TestFile, FileMode: { ReadOnly: 0 }, Paths: { cache: 'cache' } },
    'expo-image-manipulator': {
      SaveFormat: { JPEG: 'jpeg' },
      ImageManipulator: { manipulate(uri: string) {
        events.push(`manipulate:${uri}`)
        return {
          resize(value: object) { events.push(`resize:${JSON.stringify(value)}`) },
          async renderAsync() { return {
            async saveAsync(value: object) {
              events.push(`save:${JSON.stringify(value)}`)
              const result = options.sameUri ? uri : 'cache/converted.jpg'
              if (!options.sameUri) files.set(result, jpeg)
              return { uri: result }
            },
            release() { events.push('release:rendered') },
          } },
          release() { events.push('release:context') },
        }
      } },
    },
    './live-photo-probe': probe,
  }
  const module = { exports: {} as { prepareLivePhotoCover: (input: { uri: string; width?: number; height?: number; appleIdentifier?: string }) => Promise<{ uri: string; temporaryUris: string[] } | null> } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => modules[name], Uint8Array, DataView })
  return { ...module.exports, files, events, jpeg }
}

test('a normal JPEG is left untouched', async () => {
  const h = harness()
  assert.equal(await h.prepareLivePhotoCover({ uri: 'plain.jpg' }), null)
  assert.equal(h.events.some(event => event.startsWith('manipulate:')), false)
  assert.deepEqual(h.files.get('plain.jpg'), h.jpeg)
})

test('HEIC conversion keeps the verified Apple identifier and the complete JPEG', async () => {
  const h = harness()
  const result = await h.prepareLivePhotoCover({ uri: 'source.heic', width: 4032, height: 3024, appleIdentifier: identifier })
  assert.ok(result)
  const bytes = h.files.get(result.uri)!
  const actual = readAppleStillIdentifier(bytes.length, (offset, length) => bytes.slice(offset, offset + length))
  assert.equal(actual, identifier)
  const appLength = (bytes[4] << 8) | bytes[5]
  assert.deepEqual(Buffer.from(bytes.slice(2 + 2 + appLength)), h.jpeg.subarray(2))
  assert.deepEqual(Array.from(result.temporaryUris), [result.uri])
  assert.equal(h.files.has('cache/converted.jpg'), false)
  assert.equal(h.files.has('source.heic'), true)
  assert.ok(h.events.includes('resize:{"width":2048}'))
  assert.ok(h.events.includes('release:rendered') && h.events.includes('release:context'))
})

test('conversion without a verified identifier does not invent one', async () => {
  const h = harness()
  const result = await h.prepareLivePhotoCover({ uri: 'source.heic', width: 1000, height: 4000 })
  assert.equal(result?.uri, 'cache/converted.jpg')
  assert.ok(h.events.includes('resize:{"height":2048}'))
  assert.equal(h.files.has('source.heic'), true)
})

test('conversion and write failures preserve the original and clean temporary files', async () => {
  const same = harness({ sameUri: true })
  await assert.rejects(same.prepareLivePhotoCover({ uri: 'source.heic', appleIdentifier: identifier }), /LIVE_PHOTO_COVER_INVALID/)
  assert.equal(same.files.has('source.heic'), true)
  const failed = harness({ failWrite: true })
  await assert.rejects(failed.prepareLivePhotoCover({ uri: 'source.heic', appleIdentifier: identifier }), /disk full/)
  assert.deepEqual([...failed.files.keys()].sort(), ['plain.jpg', 'source.heic'])
  const closed = failed.events.findIndex(event => event.startsWith('close:cache/live-cover'))
  const deleted = failed.events.findIndex(event => event.startsWith('delete:cache/live-cover'))
  assert.ok(closed >= 0 && deleted > closed)
  assert.ok(failed.events.includes('release:rendered') && failed.events.includes('release:context'))
})
