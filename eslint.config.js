import globals from 'globals';
import js from '@eslint/js';

export default [
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'extension/auto.js'],
    languageOptions: { globals: { ...globals.browser, chrome: 'readonly', Translator: 'readonly' } },
  },
  {
    files: ['**/*.cjs', 'tests/*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_' }],
      'no-undef': 'error',
    },
  },
];
