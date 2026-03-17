'use strict';

/**
 * @file validate.js
 * Public-facing theme schema validator for the @ctms/theme package.
 *
 * Teams adding a new theme to the catalogue should call validateTheme()
 * before opening a PR. The CI gate (wcag-check.js) runs the same logic
 * automatically — this module allows the same validation to be run
 * programmatically in tooling, scripts, or unit tests without spawning
 * the full CI runner.
 *
 * @example
 * const { validateTheme } = require('@ctms/theme/src/validate');
 * const result = validateTheme(myNewTheme);
 * if (!result.valid) {
 *   console.error('Theme is not publishable:', result.errors);
 * }
 */

const { checkTheme } = require('../../../ci/wcag-lib');

// ── Public API ────────────────────────────────────────────────────────────

/**
 * Validates a single theme definition against the full WCAG 2.2 AA taxonomy.
 *
 * Checks performed:
 *   - All required tokens from the taxonomy are present and non-empty
 *   - Layout variant is a recognised value
 *   - Density class is a recognised value
 *   - All colour contrast pairs meet WCAG 2.2 AA thresholds
 *
 * @param {import('./types').ThemeDefinition} theme
 * @returns {{ valid: boolean; errors: string[]; warnings: string[] }}
 */
function validateTheme(theme) {
  if (!theme || typeof theme !== 'object') {
    return {
      valid:    false,
      errors:   ['validateTheme: argument must be a ThemeDefinition object.'],
      warnings: [],
    };
  }

  if (!theme.themeName || typeof theme.themeName !== 'string') {
    return {
      valid:    false,
      errors:   ['validateTheme: theme.themeName must be a non-empty string.'],
      warnings: [],
    };
  }

  const result   = checkTheme(theme);
  const warnings = [];

  // Advisory warnings — not blocking, but worth fixing before tagging stable
  if (!theme.meta?.description) {
    warnings.push('theme.meta.description is empty — add a one-line description for the selector UI.');
  }
  if (!theme.meta?.label) {
    warnings.push('theme.meta.label is empty — the dropdown will show the raw themeName instead.');
  }

  return {
    valid:    result.passed,
    errors:   result.errors,
    warnings,
  };
}

/**
 * Validates every theme in the catalogue.
 * Convenience wrapper for use in build scripts and tooling.
 *
 * @param {import('./types').ThemeDefinition[]} catalogue
 * @returns {{ valid: boolean; results: Array<ReturnType<typeof validateTheme> & { themeName: string }> }}
 */
function validateCatalogue(catalogue) {
  if (!Array.isArray(catalogue) || catalogue.length === 0) {
    throw new Error('validateCatalogue: argument must be a non-empty ThemeDefinition array.');
  }

  const results = catalogue.map((theme) => ({
    themeName: theme.themeName ?? '(unnamed)',
    ...validateTheme(theme),
  }));

  return {
    valid:   results.every((r) => r.valid),
    results,
  };
}

module.exports = { validateTheme, validateCatalogue };
