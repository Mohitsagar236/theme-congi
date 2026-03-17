'use strict';

/**
 * @file wcag-lib.js
 * Pure, side-effect-free WCAG 2.2 AA calculation and validation helpers.
 *
 * Design principles:
 *   - Zero side effects: no console output, no process.exit, no I/O, no state.
 *   - Every export is independently unit-testable in isolation.
 *   - Structured return types: callers own reporting / formatting decisions.
 *
 * Consumed by:
 *   - ci/wcag-check.js       CLI gate that decides exit codes and formats output
 *   - ci/__tests__/          Jest unit tests
 *   - packages/theme/src/validate.js  (re-exports checkCatalogue for tooling)
 *
 * @see https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 * @see https://www.w3.org/TR/WCAG22/
 */

// ── Token taxonomy (Section 5.2) ──────────────────────────────────────────
// Single source of truth for required token names.
// Any theme missing a token from this list will fail the CI gate.

/** @type {readonly string[]} */
const REQUIRED_TOKENS = Object.freeze([
  // Colour
  'color-bg', 'color-surface', 'color-text', 'color-text-muted',
  'color-primary', 'color-error', 'color-success', 'color-border', 'color-focus',
  // Typography
  'font-family-base', 'font-size-base', 'line-height-base',
  // Spacing
  'spacing-unit', 'card-padding', 'container-width',
  // Layout dimensions
  'sidebar-width', 'header-height',
]);

/** @type {readonly string[]} */
const VALID_LAYOUT_VARIANTS = Object.freeze(['layout-sidebar', 'layout-top-nav']);

/** @type {readonly string[]} */
const VALID_DENSITY_VARIANTS = Object.freeze(['density-compact', 'density-comfortable']);

/**
 * Colour pairings to contrast-check.
 * 'normal' = WCAG 1.4.3 (4.5:1)  |  'ui' = WCAG 2.4.11 focus / 1.4.11 non-text (3:1)
 *
 * @type {readonly [fgToken: string, bgToken: string, type: 'normal'|'ui'][]}
 */
const COLOUR_PAIRS = Object.freeze([
  ['color-text',       'color-bg',      'normal'],
  ['color-text',       'color-surface', 'normal'],
  ['color-text-muted', 'color-bg',      'normal'],
  ['color-text-muted', 'color-surface', 'normal'],
  ['color-primary',    'color-bg',      'normal'],
  ['color-primary',    'color-surface', 'normal'],
  ['color-error',      'color-bg',      'normal'],
  ['color-success',    'color-bg',      'normal'],
  ['color-focus',      'color-bg',      'ui'],
  ['color-focus',      'color-surface', 'ui'],
]);

/** Minimum contrast ratios keyed by check type. */
const CONTRAST_THRESHOLDS = Object.freeze({ normal: 4.5, ui: 3.0 });

// ── Colour math ───────────────────────────────────────────────────────────

/**
 * Parses a 6-digit hex colour string into its [R, G, B] components.
 *
 * @param {string} hex  e.g. '#2563EB' or '2563EB'
 * @returns {[number, number, number]}
 * @throws {Error} when the input is not a valid 6-digit hex string
 */
function hexToRgb(hex) {
  const clean = hex.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(
      `hexToRgb: invalid hex colour "${hex}". Expected format: #RRGGBB (6 hex digits).`
    );
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/**
 * Converts a single 8-bit colour channel value to its linear-light equivalent.
 * Applies the IEC 61966-2-1 sRGB piecewise transfer function.
 *
 * @param {number} c8bit  8-bit channel value (0–255)
 * @returns {number}      Linear-light value (0–1)
 */
function linearise(c8bit) {
  const c = c8bit / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Computes the WCAG relative luminance of a hex colour.
 * @see https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 *
 * @param {string} hex  6-digit hex colour (e.g. '#F9FAFB')
 * @returns {number}    Relative luminance in [0, 1]
 */
function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(linearise);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes the WCAG contrast ratio between two hex colours.
 * The result is always ≥ 1. Argument order is commutative.
 * @see https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio
 *
 * @param {string} colour1  6-digit hex colour
 * @param {string} colour2  6-digit hex colour
 * @returns {number}        Contrast ratio in [1, 21]
 */
function contrastRatio(colour1, colour2) {
  const l1 = relativeLuminance(colour1);
  const l2 = relativeLuminance(colour2);
  const lighter = Math.max(l1, l2);
  const darker  = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// ── Theme validation ──────────────────────────────────────────────────────

/**
 * Validates a single theme definition against the WCAG 2.2 AA taxonomy.
 *
 * Does NOT throw, log, or write to any stream — returns a structured result.
 * Callers decide how to format, report, or act on the outcome.
 *
 * @param {import('../packages/theme/src/types').ThemeDefinition} theme
 * @returns {import('../packages/theme/src/types').ThemeValidationResult}
 */
function checkTheme(theme) {
  /** @type {string[]} */
  const errors = [];

  /** @type {import('../packages/theme/src/types').CheckResult[]} */
  const checks = [];

  /**
   * Records a check result. Adds to errors only on failure.
   * @param {string}      label   Human-readable description of the check
   * @param {boolean}     passed  Whether the check passed
   * @param {string}      [errorMsg]  Error message to record on failure (defaults to label)
   */
  const record = (label, passed, errorMsg) => {
    checks.push({ label, passed });
    if (!passed) errors.push(errorMsg ?? label);
  };

  // ── Check 1: Token completeness ─────────────────────────────────────
  for (const key of REQUIRED_TOKENS) {
    const value  = theme.tokens?.[key];
    const absent = value === undefined || value === null || value === '';
    record(
      `Token --${key}`,
      !absent,
      `Missing required token: --${key}`
    );
  }

  // ── Check 2: Layout variant ─────────────────────────────────────────
  const layoutPresent = Boolean(theme.layout);
  const layoutKnown   = VALID_LAYOUT_VARIANTS.includes(theme.layout);
  record(
    `Layout variant: ${theme.layout ?? '(none)'}`,
    layoutPresent && layoutKnown,
    layoutPresent
      ? `Unknown layout variant "${theme.layout}". Valid values: ${VALID_LAYOUT_VARIANTS.join(', ')}`
      : 'Missing layout variant class (e.g. "layout-sidebar")'
  );

  // ── Check 3: Density class ──────────────────────────────────────────
  const densityPresent = Boolean(theme.density);
  const densityKnown   = VALID_DENSITY_VARIANTS.includes(theme.density);
  record(
    `Density: ${theme.density ?? '(none)'}`,
    densityPresent && densityKnown,
    densityPresent
      ? `Unknown density "${theme.density}". Valid values: ${VALID_DENSITY_VARIANTS.join(', ')}`
      : 'Missing density class (e.g. "density-comfortable")'
  );

  // ── Check 4: Colour contrast ────────────────────────────────────────
  for (const [fgKey, bgKey, type] of COLOUR_PAIRS) {
    const fg = theme.tokens?.[fgKey];
    const bg = theme.tokens?.[bgKey];

    // Absent tokens are already covered by Check 1 — skip to avoid duplicate errors
    if (!fg || !bg) continue;

    let ratio;
    try {
      ratio = contrastRatio(fg, bg);
    } catch (err) {
      record(
        `Contrast ${fgKey} / ${bgKey}`,
        false,
        `Cannot compute contrast for ${fgKey} (${fg}) / ${bgKey} (${bg}): ${err.message}`
      );
      continue;
    }

    const required = CONTRAST_THRESHOLDS[type];
    const passed   = ratio >= required;
    record(
      `Contrast ${fgKey} (${fg}) on ${bgKey} (${bg}) = ${ratio.toFixed(2)}:1 [≥${required}:1]`,
      passed,
      passed
        ? undefined
        : `Contrast FAIL — ${fgKey} (${fg}) on ${bgKey} (${bg}) = ${ratio.toFixed(2)}:1, required ≥${required}:1`
    );
  }

  return {
    themeName: theme.themeName ?? '(unnamed)',
    passed:    errors.length === 0,
    errors,
    checks,
  };
}

/**
 * Runs {@link checkTheme} across every theme in the catalogue and aggregates
 * results into a single report object.
 *
 * @param {import('../packages/theme/src/types').ThemeDefinition[]} catalogue
 * @returns {import('../packages/theme/src/types').CatalogueValidationResult}
 */
function checkCatalogue(catalogue) {
  if (!Array.isArray(catalogue) || catalogue.length === 0) {
    throw new Error('checkCatalogue: catalogue must be a non-empty array of ThemeDefinition objects.');
  }
  const results       = catalogue.map(checkTheme);
  const totalFailures = results.reduce((sum, r) => sum + r.errors.length, 0);
  return { totalFailures, results };
}

// ── Bundle size gate (Section 12.3) ──────────────────────────────────────

/**
 * Maximum allowed byte size for the compiled all-themes.js CDN bundle.
 *
 * Rationale: the bundle is loaded on every page start. Keeping it small
 * ensures startup performance remains acceptable even on slow connections.
 * 50 kB (uncompressed) allows generous room for many themes while still
 * being a meaningful quality gate. Revisit this threshold if the catalogue
 * grows beyond ~20 themes.
 *
 * @type {number}
 */
const MAX_BUNDLE_SIZE_BYTES = 50 * 1024; // 50 kB

/**
 * Checks that the compiled bundle does not exceed the agreed size threshold.
 * Does NOT throw, log, or write to any stream — returns a structured result.
 *
 * @param {number} actualBytes  Byte length of the compiled bundle (Buffer.byteLength)
 * @param {number} [maxBytes]   Override the default threshold (useful in tests)
 * @returns {{ passed: boolean; actualBytes: number; maxBytes: number; label: string }}
 */
function checkBundleSize(actualBytes, maxBytes = MAX_BUNDLE_SIZE_BYTES) {
  const passed = actualBytes <= maxBytes;
  const label  = `Bundle size ${(actualBytes / 1024).toFixed(1)} kB (limit ${(maxBytes / 1024).toFixed(0)} kB)`;
  return { passed, actualBytes, maxBytes, label };
}

// ── Exports ───────────────────────────────────────────────────────────────

module.exports = {
  // Pure colour-math helpers (individually testable)
  hexToRgb,
  linearise,
  relativeLuminance,
  contrastRatio,
  // Validators
  checkTheme,
  checkCatalogue,
  // Bundle size gate (Section 12.3)
  checkBundleSize,
  MAX_BUNDLE_SIZE_BYTES,
  // Constants — exported so consumers share the canonical values
  REQUIRED_TOKENS,
  VALID_LAYOUT_VARIANTS,
  VALID_DENSITY_VARIANTS,
  COLOUR_PAIRS,
  CONTRAST_THRESHOLDS,
};
