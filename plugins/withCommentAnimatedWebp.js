const { withGradleProperties } = require('@expo/config-plugins')

// Preserve browser-generated animated WebP (including historical comment images).
// Expo's Android template supplies Fresco dependencies based on these properties.
// Keep the original GIF decoder and static WebP support enabled.
module.exports = function withCommentAnimatedWebp(config) {
  return withGradleProperties(config, (modConfig) => {
    const required = { 'expo.gif.enabled': 'true', 'expo.webp.enabled': 'true', 'expo.webp.animated': 'true' }
    modConfig.modResults = modConfig.modResults.filter(entry => entry.type !== 'property' || !(entry.key in required))
    for (const [key, value] of Object.entries(required)) modConfig.modResults.push({ type: 'property', key, value })
    return modConfig
  })
}
