// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['android/*', 'ios/*', '.expo/*'] },
  {
    // Constitution IX: no console output from app code (it could carry amounts or names).
    files: ['App.tsx', 'src/**/*.{ts,tsx}'],
    rules: {
      'no-console': 'error',
      // Constitution XI: no hardcoded user-facing text. All text comes from src/i18n/locales via t().
      // (User-facing props such as accessibilityLabel are checked by tools/check-i18n.mjs.)
      'react/jsx-no-literals': ['error', { noStrings: true, ignoreProps: true }],
    },
  },
]);
