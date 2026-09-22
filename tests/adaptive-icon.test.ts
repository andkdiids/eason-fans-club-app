import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const root = process.cwd()
const appConfig = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo
const adaptiveIcon = appConfig.android.adaptiveIcon

test('Android adaptive icon uses full background and safe-zone foreground layers', () => {
  assert.equal(adaptiveIcon.backgroundColor, '#01131C')
  assert.equal(adaptiveIcon.backgroundImage, './assets/images/android-icon-background-full.png')
  assert.equal(adaptiveIcon.foregroundImage, './assets/images/android-icon-foreground-safe-overlay.png')
  assert.notEqual(adaptiveIcon.foregroundImage, './assets/images/icon.png')
  assert.equal(adaptiveIcon.monochromeImage, './assets/images/android-icon-monochrome.png')
})

test('Android adaptive icon layers are checked-in artwork assets', () => {
  assert.equal(existsSync(join(root, adaptiveIcon.backgroundImage)), true)
  assert.equal(existsSync(join(root, adaptiveIcon.foregroundImage)), true)
  assert.equal(appConfig.android.package, 'fans.ecfc.app')
  assert.equal(appConfig.version, '1.0.0-beta.1')
})
