import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const require = createRequire(import.meta.url)
const { extendBackupRules } = require('../plugins/withMusicLocalPrivacy.js')
test('local music and artwork stay excluded from Android cloud backup and device transfer without broadening existing backup inclusions', () => {
  for (const [file, extraction] of [['secure_store_backup_rules.xml', false], ['secure_store_data_extraction_rules.xml', true]] as const) {
    const original = readFileSync(`node_modules/expo-secure-store/android/src/main/res/xml/${file}`, 'utf8')
    const updated = extendBackupRules(original, extraction)
    assert.equal((updated.match(/<include /g) || []).length, (original.match(/<include /g) || []).length)
    assert.equal((updated.match(/path="SecureStore"/g) || []).length, extraction ? 2 : 1)
    assert.equal(updated.split('path="ecfc_music_state.xml"').length - 1, extraction ? 2 : 1)
    assert.doesNotMatch(updated, /<include domain="(?:database|file)"/)
    assert.doesNotMatch(updated, /<exclude domain="(?:database|file)"/)
  }
})

 test('privacy exclusions cover all music domains when a source rule includes them', () => {
  const original = '<full-backup-content><include domain="sharedpref" path="."/><include domain="database" path="."/><include domain="file" path="."/><exclude domain="sharedpref" path="SecureStore"/></full-backup-content>'
  const updated = extendBackupRules(original, false)
  for (const value of ['ecfc_music_state.xml', 'ecfc_music.db', 'ecfc_music.db-wal', 'ecfc_music.db-shm', 'ecfc-music-artwork/']) assert.ok(updated.includes(`path="${value}"`))
  assert.equal((updated.match(/<include /g) || []).length, 3)
})
