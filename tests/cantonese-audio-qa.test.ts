import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { AudioQaTrace, audioPlayerErrorType, formatAudioQaReport, isMp3Header, safeAudioErrorCode } from '../src/features/cantonese/audio/qa-diagnostic'

test('audio QA trace records stages and timings without URLs or credentials', () => {
  const trace = new AudioQaTrace('foundation.tone.faan1', 1000)
  trace.add('TAP', 'STARTED', 1000)
  trace.setTokenPresent(true)
  trace.add('AUTH', 'BEARER_PRESENT', 1005)
  trace.addHttpStatus(401)
  trace.addHttpStatus(200)
  trace.setServerCode('AUDIO_UNAVAILABLE')
  trace.setDownloadHttpStatus(200)
  trace.setDownloadResult(true, 8152)
  trace.add('FILE_CHECK', 'VALID_MP3', 1225)
  trace.add('PLAYER_PLAYING', 'NATIVE_PLAYING', 1300)
  trace.setFinalState('PLAYING')
  const text = formatAudioQaReport(trace.snapshot())
  assert.match(text, /audioId=foundation\.tone\.faan1/)
  assert.match(text, /apiHttp=401 -> 200/)
  assert.match(text, /fileSize=8152/)
  assert.match(text, /225ms \(\+220ms\) FILE_CHECK VALID_MP3/)
  assert.doesNotMatch(text, /https:|Bearer\s+\S+|Authorization:|SecretKey/i)
})

test('untrusted audio IDs, server values and player messages cannot leak into report', () => {
  const signedUrl = 'https://cos.example/audio.mp3?nonce=private'
  const trace = new AudioQaTrace(signedUrl, 0)
  trace.setServerCode(signedUrl)
  trace.setPlayerError(signedUrl)
  trace.add('FAILED', signedUrl, 20)
  const text = formatAudioQaReport(trace.snapshot())
  assert.match(text, /audioId=OTHER/)
  assert.match(text, /serverCode=NONE/)
  assert.doesNotMatch(text, /cos\.example|private|https:/)
  assert.equal(safeAudioErrorCode('AUDIO_UNAVAILABLE'), 'AUDIO_UNAVAILABLE')
})

test('MP3 header check and player error classification are safe', () => {
  assert.equal(isMp3Header(Uint8Array.from([0x49, 0x44, 0x33, 0x04])), true)
  assert.equal(isMp3Header(Uint8Array.from([0xff, 0xfb, 0x92, 0x00])), true)
  assert.equal(isMp3Header(Uint8Array.from([0x3c, 0x68, 0x74, 0x6d])), false)
  assert.equal(audioPlayerErrorType('SSL certificate failed for https://signed.example/?nonce=private'), 'TLS')
})

test('foundation audio diagnostics stay build-gated and click-only in the active lesson player', () => {
  const provider = readFileSync(join(process.cwd(), 'src/features/cantonese/audio/provider.ts'), 'utf8')
  const screen = readFileSync(join(process.cwd(), 'app/cantonese/lesson/[lessonId].tsx'), 'utf8')
  const legacyRoute = readFileSync(join(process.cwd(), 'app/cantonese/foundation.tsx'), 'utf8')
  assert.match(provider, /isQaDiagnosticBuildEnabled\(\) && audioId\.startsWith\('foundation\.'\)/)
  assert.match(provider, /if \(trace\) \{[\s\S]*downloadQaAudio/)
  assert.match(provider, /player\.replace\(source\)/)
  assert.match(screen, /audioQaBuild && audio\.qaReport/)
  assert.match(screen, /setStringAsync\(formatAudioQaReport/)
  assert.match(legacyRoute, /Redirect href=.*cantonese-foundation-tone-intro/)
  assert.doesNotMatch(screen, /audio\.preload\(FOUNDATION_TONES/)
})
