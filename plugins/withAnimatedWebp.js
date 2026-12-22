const { withGradleProperties } = require('@expo/config-plugins')

module.exports = function withAnimatedWebp(config) {
  return withGradleProperties(config, (modConfig) => {
    for (const key of ['expo.gif.enabled', 'expo.webp.enabled', 'expo.webp.animated']) {
      const previous = modConfig.modResults.find(item => item.type === 'property' && item.key === key)
      if (previous) previous.value = 'true'
      else modConfig.modResults.push({ type: 'property', key, value: 'true' })
    }
    return modConfig
  })
}