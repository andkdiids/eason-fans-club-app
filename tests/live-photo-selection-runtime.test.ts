import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import * as probe from '../src/lib/live-photo-probe'
import * as heic from '../src/lib/heic-motion'
import * as apple from '../src/lib/apple-live-photo'

const source = readFileSync(new URL('../src/lib/live-photo-selection.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText

function box(type: string, content: Uint8Array) {
  const bytes = Buffer.alloc(8 + content.length)
  bytes.writeUInt32BE(bytes.length)
  bytes.write(type, 4)
  bytes.set(content, 8)
  return bytes
}

test('selection preserves mixed media order, keeps readable stills when paired metadata is missing or broken and isolates unreadable entries', () => {
  const files = new Map<string, Uint8Array>()
  const mp4 = box('ftyp', Buffer.from('isom\0\0\0\0'))
  const heicStill = box('ftyp', Buffer.from('heic\0\0\0\0'))
  files.set('still.png', Buffer.from('89504e470d0a1a0a00000000', 'hex'))
  files.set('motion.heic', Buffer.concat([heicStill, box('mpvd', mp4)]))
  files.set('motion.jpg', Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff]),
    Buffer.from(`<rdf:Description GCamera:MotionPhoto="1" GCamera:MicroVideoOffset="${mp4.length}"/>`),
    mp4,
  ]))
  files.set('missing.jpg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('ContentIdentifier 12345678-1234-1234-1234-123456789012')]))
  files.set('paired.mov', Buffer.concat([box('ftyp', Buffer.from('qt  \0\0\0\0')), Buffer.from('com.apple.quicktime.content.identifier 12345678-1234-1234-1234-123456789012')]))
  files.set('wrong.mov', Buffer.concat([box('ftyp', Buffer.from('qt  \0\0\0\0')), Buffer.from('com.apple.quicktime.content.identifier 87654321-4321-4321-4321-210987654321')]))
  files.set('broken.heic', Buffer.concat([heicStill, Buffer.from([0, 0, 0, 99, 109, 112, 118, 100])]))
  let uuid = 0
  class TestFile {
    uri: string
    constructor(parent: string, name?: string) { this.uri = name ? `${parent}/${name}` : parent }
    get size() { return files.get(this.uri)?.length || 0 }
    get exists() { return files.has(this.uri) }
    create() { files.set(this.uri, new Uint8Array()) }
    delete() { files.delete(this.uri) }
    open() {
      let offset = 0
      const uri = this.uri
      return {
        get offset() { return offset }, set offset(value: number) { offset = value },
        readBytes(length: number) { const value = files.get(uri)!.slice(offset, offset + length); offset += value.length; return value },
        writeBytes(value: Uint8Array) { files.set(uri, Buffer.concat([files.get(uri)!, value])); offset += value.length },
        close() {},
      }
    }
  }
  const modules: Record<string, unknown> = {
    'expo-crypto': { randomUUID: () => `uuid-${++uuid}` },
    'expo-file-system': { File: TestFile, FileMode: { ReadOnly: 0 }, Paths: { cache: 'cache' } },
    './live-photo-probe': probe,
    './heic-motion': heic,
    './apple-live-photo': apple,
  }
  const module = { exports: {} as { classifyPostSelection: (assets: object[]) => { media: { asset: { uri: string }; kind: string; size: number; appleIdentifier?: string; extracted?: { coverUri: string; videoUri: string } }[]; missingVideo: boolean } } }
  runInNewContext(js, { module, exports: module.exports, require: (name: string) => modules[name], Uint8Array })
  const asset = (uri: string, mimeType?: string) => ({ uri, mimeType, type: 'image' })
  const result = module.exports.classifyPostSelection([asset('still.png'), asset('motion.heic', 'image/heic'), asset('motion.jpg', 'image/jpeg'), asset('missing.jpg', 'image/jpeg')])
  assert.deepEqual(Array.from(result.media, item => [item.asset.uri, item.kind]), [['still.png', 'image'], ['motion.heic', 'live-photo'], ['motion.jpg', 'live-photo'], ['missing.jpg', 'image']])
  assert.equal(result.missingVideo, true)
  assert.equal(result.media[1].size, files.get('motion.heic')!.length)
  assert.deepEqual(files.get(result.media[1].extracted!.coverUri), heicStill)
  assert.deepEqual(files.get(result.media[1].extracted!.videoUri), mp4)

  const standalone=module.exports.classifyPostSelection([{uri:'paired.mov',mimeType:'video/quicktime',type:'video'}])
  assert.equal(standalone.media.length,1)
  assert.equal(standalone.media[0].kind,'video')

  const paired = module.exports.classifyPostSelection([
    { ...asset('missing.jpg', 'image/jpeg'), type: 'livePhoto' },
    { uri: 'paired.mov', mimeType: 'video/quicktime', type: 'video' },
  ])
  assert.equal(paired.media.length, 1)
  assert.equal(paired.media[0].kind, 'live-photo')
  assert.equal(paired.media[0].appleIdentifier, '12345678-1234-1234-1234-123456789012')
  assert.equal(paired.missingVideo, false)

  const explicit = module.exports.classifyPostSelection([
    { ...asset('missing.jpg', 'image/jpeg'), type: 'livePhoto', pairedVideoAsset: { uri: 'paired.mov', mimeType: 'video/quicktime', type: 'video' } },
  ])
  assert.equal(explicit.media[0].appleIdentifier, paired.media[0].appleIdentifier)
  const mismatch = module.exports.classifyPostSelection([
    { ...asset('missing.jpg', 'image/jpeg'), type: 'livePhoto', pairedVideoAsset: { uri: 'wrong.mov', mimeType: 'video/quicktime', type: 'video' } },
  ])
  assert.equal(mismatch.media.length, 1)
  assert.equal(mismatch.media[0].kind, 'image')
  assert.equal(mismatch.missingVideo, true)

  const embedded = module.exports.classifyPostSelection([{ ...asset('motion.heic', 'image/heic'), type: 'livePhoto' }])
  assert.equal(embedded.media[0].kind, 'live-photo')
  assert.equal(embedded.missingVideo, false)

  const broken = module.exports.classifyPostSelection([asset('motion.heic', 'image/heic'), asset('broken.heic', 'image/heic'), asset('lost.jpg', 'image/jpeg'), asset('still.png')])
  assert.deepEqual(Array.from(broken.media, item => [item.asset.uri, item.kind]), [['motion.heic', 'live-photo'], ['broken.heic', 'image'], ['still.png', 'image']])
  assert.equal(broken.missingVideo, true)
  assert.equal((broken as {unreadable?: number}).unreadable, 1)
  const noClip = module.exports.classifyPostSelection([{ ...asset('still.png', 'image/png'), type: 'livePhoto' }])
  assert.equal(noClip.media[0].kind, 'image')
  assert.equal(noClip.missingVideo, true)
})
