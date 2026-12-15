// ESLint flat config. The boundaries rules enforce ADR 0006 (dependencies point inward only).
// src/main.tsx is the composition root: it is outside every layer and may import all of them.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'coverage', 'spikes', 'node_modules', 'private', 'public/ocr'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { boundaries, 'react-hooks': reactHooks },
    settings: {
      'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js'] } },
      'boundaries/elements': [
        { type: 'domain', pattern: 'src/domain' },
        { type: 'application', pattern: 'src/application' },
        { type: 'adapters', pattern: 'src/adapters' },
        { type: 'ui', pattern: 'src/ui' },
        { type: 'workers', pattern: 'src/workers' },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'boundaries/dependencies': [
        2,
        {
          default: 'disallow',
          policies: [
            { from: { element: { type: 'domain' } }, allow: { to: { element: { type: 'domain' } } } },
            {
              from: { element: { type: 'application' } },
              allow: { to: { element: { types: ['application', 'domain'] } } },
            },
            {
              from: { element: { type: 'adapters' } },
              allow: { to: { element: { types: ['adapters', 'application', 'domain'] } } },
            },
            {
              from: { element: { type: 'workers' } },
              allow: { to: { element: { types: ['workers', 'adapters', 'domain'] } } },
            },
            {
              from: { element: { type: 'ui' } },
              allow: { to: { element: { types: ['ui', 'application', 'domain'] } } },
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'All data goes through repository ports (ADR 0006).' },
      ],
    },
  },
  {
    // Tests are small composition roots: they may wire adapters (e.g. in-memory repositories) into use cases.
    // Production code keeps the layer rule (DL-56).
    files: ['src/**/*.test.{ts,tsx}'],
    rules: { 'boundaries/dependencies': 'off' },
  },
  {
    // Build and maintenance scripts run in Node.
    files: ['tools/**/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', URL: 'readonly', fetch: 'readonly' } },
  },
  {
    // Domain code is pure: no browser or storage APIs (NFR-11).
    files: ['src/domain/**/*.ts'],
    ignores: ['src/domain/**/*.test.ts'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'indexedDB', 'fetch', 'navigator'],
    },
  },
);
