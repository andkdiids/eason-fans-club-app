import expoConfig from 'eslint-config-expo/flat.js'

export default [
  ...expoConfig,
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'coverage/**', 'components/**', 'constants/**'],
  },
  {
    rules: {
      // Async bootstrap/data loading intentionally updates React state from an effect.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]
