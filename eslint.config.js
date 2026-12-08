// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'public/sw.js', 'backend/*'],
  },
  {
    rules: {
      // Strict React Compiler checks: shown as warnings for now, they don't block a merge.
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // Vercel serverless functions run in Node.
    files: ['api/**/*.js'],
    languageOptions: { globals: { Buffer: 'readonly', process: 'readonly', console: 'readonly' } },
  },
  {
    // Reanimated shared values are meant to be written via `.value` inside gestures.
    files: ['src/components/zoomable-photo.tsx'],
    rules: { 'react-hooks/immutability': 'off' },
  },
]);
