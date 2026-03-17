/**
 * @file .eslintrc.cjs
 * ESLint configuration for the CTMS theme system.
 *
 * Rule philosophy:
 *   - Catch real bugs (eqeqeq, no-var, prefer-const)
 *   - Enforce consistency without blocking CI on style (Prettier owns that)
 *   - Two environments: Node.js CommonJS for CI / packages; browser ESM for host-app
 *
 * Run:  npm run lint
 */

'use strict';

module.exports = {
  root: true,

  // ── Default environment: Node.js CommonJS scripts ─────────────────────
  env: {
    node:   true,
    es2022: true,
  },
  parserOptions: {
    ecmaVersion: 2022,
    sourceType:  'script',
  },
  extends: ['eslint:recommended'],

  rules: {
    // Error-class rules — any violation blocks CI
    'no-var':         'error',
    'prefer-const':   'error',
    'eqeqeq':        ['error', 'always', { null: 'ignore' }],
    'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    'strict':        ['error', 'global'],

    // Warn-class rules — visible in editor, do not block CI
    'no-console':    'off',  // CI scripts and logger legitimately use console
    'no-shadow':     'warn',
  },

  overrides: [
    // ── Browser ES modules (host-app, example-mfe) ─────────────────────
    {
      files: ['host-app/**/*.js', 'example-mfe/**/*.js'],
      parserOptions: {
        ecmaVersion: 2022,
        sourceType:  'module',
      },
      env: {
        browser: true,
        node:    false,
      },
      rules: {
        // ES modules are implicitly strict — the directive is unnecessary
        'strict': 'off',
      },
    },

    // ── Jest test files ────────────────────────────────────────────────
    {
      files: ['**/__tests__/**/*.test.js'],
      env: {
        jest: true,
      },
      rules: {
        // Tests reasonably use magic numbers for expected values
        'no-magic-numbers': 'off',
      },
    },

    // ── Build scripts ──────────────────────────────────────────────────
    {
      files: ['packages/theme/build/**/*.js', 'ci/**/*.js'],
      rules: {
        // Build + CI scripts write to stdout deliberately
        'no-console': 'off',
      },
    },
  ],
};
