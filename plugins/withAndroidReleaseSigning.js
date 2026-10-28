const { withAppBuildGradle } = require('@expo/config-plugins')

const CONFIG_MARKER = '// ECFC_ANDROID_RELEASE_SIGNING_CONFIG'
const VALIDATION_MARKER = '// ECFC_ANDROID_RELEASE_SIGNING_VALIDATION'

function applyReleaseSigningToGradle(contents) {
  const hasConfigMarker = contents.includes(CONFIG_MARKER)
  const hasValidationMarker = contents.includes(VALIDATION_MARKER)
  if (hasConfigMarker && hasValidationMarker) {
    return contents
  }
  if (hasConfigMarker || hasValidationMarker) {
    throw new Error(
      'Could not safely add ECFC Release signing: the existing signing configuration is only partially applied.',
    )
  }

  const lineEnding = contents.includes('\r\n') ? '\r\n' : '\n'
  contents = contents.replace(/\r\n/g, '\n')

  const signingConfigAnchor = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {`

  if (!contents.includes(signingConfigAnchor)) {
    throw new Error(
      'Could not safely add ECFC Release signing: the Expo Android signingConfigs template changed.',
    )
  }

  const releaseSigningConfig = `        release {
            if (ecfcReleaseKeystoreFile) storeFile = file(ecfcReleaseKeystoreFile)
            if (ecfcReleaseKeystorePassword) storePassword = ecfcReleaseKeystorePassword
            if (ecfcReleaseKeyAlias) keyAlias = ecfcReleaseKeyAlias
            if (ecfcReleaseKeyPassword) keyPassword = ecfcReleaseKeyPassword
        }
`

  let result = contents.replace(
    signingConfigAnchor,
    signingConfigAnchor.replace(
      '    }\n    buildTypes {',
      `${releaseSigningConfig}    }\n    buildTypes {`,
    ),
  )

  const buildTypesStart = result.indexOf('    buildTypes {')
  const releaseBuildTypeStart = result.indexOf('        release {', buildTypesStart)
  const releaseBuildTypeEnd = result.indexOf('\n        }', releaseBuildTypeStart)
  if (buildTypesStart < 0 || releaseBuildTypeStart < 0 || releaseBuildTypeEnd < 0) {
    throw new Error(
      'Could not safely add ECFC Release signing: the Expo Android release build type changed.',
    )
  }

  const releaseBuildType = result.slice(releaseBuildTypeStart, releaseBuildTypeEnd)
  const debugSigningReferences = releaseBuildType.match(/signingConfig\s+signingConfigs\.debug/g) || []
  if (debugSigningReferences.length !== 1) {
    throw new Error(
      'Could not safely add ECFC Release signing: expected one Debug signing reference in the Release build type.',
    )
  }
  result = result.replace(
    releaseBuildType,
    releaseBuildType.replace('signingConfig signingConfigs.debug', 'signingConfig signingConfigs.release'),
  )

  const androidBlockStart = result.indexOf('\nandroid {')
  if (androidBlockStart < 0) {
    throw new Error('Could not safely add ECFC Release signing: Android Gradle block was not found.')
  }

  const config = `${CONFIG_MARKER}
def ecfcReleaseValue = { String name ->
    def gradleValue = project.findProperty(name)
    def environmentValue = System.getenv(name)
    gradleValue != null ? gradleValue.toString() : environmentValue
}
def ecfcReleaseKeystoreFile = ecfcReleaseValue('ECFC_ANDROID_KEYSTORE_FILE')
def ecfcReleaseKeystorePassword = ecfcReleaseValue('ECFC_ANDROID_KEYSTORE_PASSWORD')
def ecfcReleaseKeyAlias = ecfcReleaseValue('ECFC_ANDROID_KEY_ALIAS')
def ecfcReleaseKeyPassword = ecfcReleaseValue('ECFC_ANDROID_KEY_PASSWORD')
`
  result = `${result.slice(0, androidBlockStart + 1)}${config}${result.slice(androidBlockStart + 1)}`

  const validation = `
${VALIDATION_MARKER}
def ecfcValidateReleaseSigning = {
    def signingValues = [
        'ECFC_ANDROID_KEYSTORE_FILE': ecfcReleaseKeystoreFile,
        'ECFC_ANDROID_KEYSTORE_PASSWORD': ecfcReleaseKeystorePassword,
        'ECFC_ANDROID_KEY_ALIAS': ecfcReleaseKeyAlias,
        'ECFC_ANDROID_KEY_PASSWORD': ecfcReleaseKeyPassword,
    ]
    def missingValues = signingValues.findAll { name, value -> value == null || value.trim().isEmpty() }
    if (!missingValues.isEmpty()) {
        throw new GradleException('Android Release signing requires: ' + missingValues.keySet().join(', '))
    }
    if (!file(ecfcReleaseKeystoreFile).isFile()) {
        throw new GradleException('Android Release signing keystore file does not exist.')
    }
}
def ecfcReleaseRequested = gradle.startParameter.taskNames.any { taskName ->
    taskName.toLowerCase(Locale.ROOT).contains('release')
}
if (ecfcReleaseRequested) ecfcValidateReleaseSigning()
tasks.configureEach { task ->
    if (task.name == 'validateSigningRelease') {
        task.doFirst { ecfcValidateReleaseSigning() }
    }
}
`

  return `${result.trimEnd()}\n${validation}`.replace(/\n/g, lineEnding)
}

function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyReleaseSigningToGradle(modConfig.modResults.contents)
    return modConfig
  })
}

module.exports = withAndroidReleaseSigning
module.exports.applyReleaseSigningToGradle = applyReleaseSigningToGradle
