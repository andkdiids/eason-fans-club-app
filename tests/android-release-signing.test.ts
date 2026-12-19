import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { createRequire } from 'node:module'

const projectRoot = process.cwd()
const requireFromProject = createRequire(join(projectRoot, 'tests', 'android-release-signing.test.ts'))
const withAndroidReleaseSigning = requireFromProject('../plugins/withAndroidReleaseSigning.js') as ((
  config: Record<string, unknown>,
) => Record<string, unknown>) & {
  applyReleaseSigningToGradle: (contents: string) => string
}
const { applyReleaseSigningToGradle } = withAndroidReleaseSigning

const gradleFixture = `apply plugin: "com.android.application"

android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
        }
    }
}
`

test('Android Release uses a distinct keystore and never falls back to Debug', () => {
  const result = applyReleaseSigningToGradle(gradleFixture)
  const buildTypesStart = result.indexOf('    buildTypes {')
  const releaseBuildTypeStart = result.indexOf('        release {', buildTypesStart)
  const releaseBuildTypeEnd = result.indexOf('\n        }', releaseBuildTypeStart)
  const releaseBlock = result.slice(releaseBuildTypeStart, releaseBuildTypeEnd)
  const signingConfigsStart = result.indexOf('    signingConfigs {')
  const signingConfigsEnd = result.indexOf('    buildTypes {', signingConfigsStart)
  const signingConfigsBlock = result.slice(signingConfigsStart, signingConfigsEnd)
  const releaseSigningBlock = signingConfigsBlock.slice(signingConfigsBlock.indexOf('        release {'))

  assert.equal((result.match(/^    signingConfigs \{$/gm) || []).length, 1)
  assert.match(result, /signingConfig signingConfigs\.release/)
  assert.match(result, /debug\s*\{\s*signingConfig signingConfigs\.debug/s)
  assert.match(releaseBlock, /signingConfig signingConfigs\.release/)
  assert.doesNotMatch(releaseBlock, /signingConfig signingConfigs\.debug/)
  assert.match(releaseSigningBlock, /storePassword = ecfcReleaseKeystorePassword/)
  assert.doesNotMatch(releaseSigningBlock, /storePassword\s+['"]android['"]|signingConfigs\.debug/)
})

test('Android Release requires all four credentials and an existing keystore file', () => {
  const result = applyReleaseSigningToGradle(gradleFixture)

  for (const name of [
    'ECFC_ANDROID_KEYSTORE_FILE',
    'ECFC_ANDROID_KEYSTORE_PASSWORD',
    'ECFC_ANDROID_KEY_ALIAS',
    'ECFC_ANDROID_KEY_PASSWORD',
  ]) {
    assert.match(result, new RegExp(name))
  }
  assert.match(result, /Android Release signing requires:/)
  assert.match(result, /Android Release signing keystore file does not exist/)
  assert.match(result, /task\.name == 'validateSigningRelease'/)
})

test('Android Release signing plugin is registered in app config and keeps credentials out of source', () => {
  const appConfig = JSON.parse(readFileSync(join(projectRoot, 'app.json'), 'utf8'))
  const source = readFileSync(join(projectRoot, 'plugins/withAndroidReleaseSigning.js'), 'utf8')

  assert.ok(appConfig.expo.plugins.includes('./plugins/withAndroidReleaseSigning'))
  assert.match(appConfig.expo.version, /^1\.0\.0-beta\.[1-9][0-9]*$/)
  assert.equal(appConfig.expo.android.package, 'fans.ecfc.app')
  assert.ok(Number.isSafeInteger(appConfig.expo.android.versionCode) && appConfig.expo.android.versionCode >= 54)
  assert.ok(appConfig.expo.plugins.some((plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-sensors'))
  assert.match(source, /System\.getenv\(name\)/)
  assert.match(source, /storePassword = ecfcReleaseKeystorePassword/)
  assert.match(source, /keyPassword = ecfcReleaseKeyPassword/)
})

test('Android Release signing transformation is idempotent and fails closed on unknown templates', () => {
  const once = applyReleaseSigningToGradle(gradleFixture)

  assert.equal(applyReleaseSigningToGradle(once), once)
  assert.throws(() => applyReleaseSigningToGradle('android { }'), /Expo Android signingConfigs template changed/)
})

test('Android Release signing fails closed when only one generated marker remains', () => {
  assert.throws(
    () => applyReleaseSigningToGradle(`${gradleFixture}\n// ECFC_ANDROID_RELEASE_SIGNING_CONFIG\n`),
    /signing configuration is only partially applied/,
  )
  assert.throws(
    () => applyReleaseSigningToGradle(`${gradleFixture}\n// ECFC_ANDROID_RELEASE_SIGNING_VALIDATION\n`),
    /signing configuration is only partially applied/,
  )
})

test('Android Release plugin applies through Expo appBuildGradle mod and preserves CRLF files', async () => {
  const config = withAndroidReleaseSigning({ mods: { android: {} } })
  const input = gradleFixture.replace(/\n/g, '\r\n')
  const result = await (config.mods as any).android.appBuildGradle({
    modResults: { contents: input },
    modRequest: {},
  })

  assert.match(result.modResults.contents, /signingConfig signingConfigs\.release/)
  assert.ok(result.modResults.contents.includes('\r\n'))
  assert.ok(!result.modResults.contents.replace(/\r\n/g, '').includes('\n'))
})
