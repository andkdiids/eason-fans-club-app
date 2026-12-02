import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const require = createRequire(import.meta.url)
const { applyScreensFix } = require('../scripts/apply-screens-fix.cjs')
const patch = require('../scripts/vendor/react-native-screens-4.26.2.json')

test('vendor backport accepts a patched installation, is idempotent and rejects source drift before writes', () => {
  const root = mkdtempSync(join(tmpdir(), 'ecfc-screens-'))
  try {
    const directory = join(root, 'node_modules/react-native-screens')
    mkdirSync(directory, { recursive: true })
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ version: patch.version }))
    for (const file of patch.files) {
      const destination = join(directory, file.path)
      mkdirSync(join(destination, '..'), { recursive: true })
      writeFileSync(destination, file.content)
    }
    assert.equal(applyScreensFix(root), 0)
    const first = join(directory, patch.files[0].path)
    writeFileSync(first, 'unexpected upstream source')
    assert.throws(() => applyScreensFix(root), /Unrecognized screens source/)
    assert.equal(readFileSync(first, 'utf8'), 'unexpected upstream source')
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ version: '4.27.0' }))
    assert.throws(() => applyScreensFix(root), /Review the screens backport/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
