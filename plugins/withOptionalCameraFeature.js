const { withAndroidManifest } = require('@expo/config-plugins')

module.exports = function withOptionalCameraFeature(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest
    const features = manifest['uses-feature'] || (manifest['uses-feature'] = [])
    const hasOptionalCamera = features.some((feature) =>
      feature.$?.['android:name'] === 'android.hardware.camera'
      && feature.$?.['android:required'] === 'false',
    )

    if (!hasOptionalCamera) {
      features.push({
        $: {
          'android:name': 'android.hardware.camera',
          'android:required': 'false',
        },
      })
    }

    return modConfig
  })
}
