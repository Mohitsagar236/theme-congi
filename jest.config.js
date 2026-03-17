/**
 * @file jest.config.js
 * Jest configuration for the CTMS theme system.
 *
 * Test scope:
 *   - ci/wcag-lib.js          Pure WCAG helpers — contrast math, theme validation
 *   - packages/theme/src/     Catalogue completeness, theme shape, validate.js
 *
 * The host-app browser modules (ThemeService, main.js) require a browser
 * environment and are tested via integration tests or a Vitest/jsdom setup
 * (out of scope for this runner).
 *
 * @type {import('jest').Config}
 */
module.exports = {
  testEnvironment: 'node',

  // Discover test files under any __tests__ directory
  testMatch: ['**/__tests__/**/*.test.js'],

  // Collect coverage from the pure-logic modules only
  collectCoverageFrom: [
    'ci/wcag-lib.js',
    'packages/theme/src/**/*.js',
    '!packages/theme/src/__tests__/**',
    '!packages/theme/src/themes/**',   // Theme data files — not logic
  ],

  coverageThreshold: {
    global: {
      lines:     80,
      functions: 80,
      branches:  70,
    },
  },

  // Emit a readable summary on the CLI
  verbose: true,
};
