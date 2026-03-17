'use strict';

/**
 * @file wcag-lib.test.js
 * Unit tests for ci/wcag-lib.js — the pure, side-effect-free WCAG helpers.
 *
 * Philosophy:
 *   - Every test is independent. No shared mutable state.
 *   - Known-good values are derived from WCAG spec examples.
 *   - Failure paths are as important as success paths.
 *   - Tests are the executable specification of wcag-lib's contract.
 */

const {
  hexToRgb,
  linearise,
  relativeLuminance,
  contrastRatio,
  checkTheme,
  checkCatalogue,
  checkBundleSize,
  MAX_BUNDLE_SIZE_BYTES,
  REQUIRED_TOKENS,
  VALID_LAYOUT_VARIANTS,
  VALID_DENSITY_VARIANTS,
  CONTRAST_THRESHOLDS,
} = require('../wcag-lib');

// ── Test fixture helpers ──────────────────────────────────────────────────

/**
 * Builds a minimal but fully valid ThemeDefinition that passes all checks.
 * Tests that need to verify a failure path override individual properties.
 */
function makeValidTheme(overrides = {}) {
  return {
    themeName: 'test-light',
    meta: {
      label:       'Test Light',
      description: 'Fixture theme for unit tests',
    },
    layout:  'layout-sidebar',
    density: 'density-comfortable',
    tokens: {
      // Colour — all pairs produce ≥4.5:1 (or ≥3:1 for ui) against each other
      'color-bg':          '#F9FAFB',
      'color-surface':     '#FFFFFF',
      'color-text':        '#111827',   // 16.98:1 on #F9FAFB
      'color-text-muted':  '#4B5563',   // 7.23:1 on #F9FAFB
      'color-primary':     '#2563EB',   // 4.95:1 on #F9FAFB
      'color-error':       '#B91C1C',   // 6.19:1 on #F9FAFB
      'color-success':     '#065F46',   // 7.35:1 on #F9FAFB
      'color-border':      '#D1D5DB',
      'color-focus':       '#2563EB',   // 4.95:1 on #F9FAFB (≥3:1 UI)
      // Typography
      'font-family-base':  'Inter, system-ui, sans-serif',
      'font-size-base':    '1rem',
      'line-height-base':  '1.5',
      // Spacing
      'spacing-unit':      '0.25rem',
      'card-padding':      '1.5rem',
      'container-width':   '1280px',
      // Layout
      'sidebar-width':     '240px',
      'header-height':     '64px',
      ...overrides.tokens,
    },
    ...overrides,
    // Spread tokens override separately so callers can do:
    //   makeValidTheme({ tokens: { 'color-bg': '#bad' } })
  };
}

// ── hexToRgb ─────────────────────────────────────────────────────────────

describe('hexToRgb', () => {
  test('parses white (#FFFFFF) correctly', () => {
    expect(hexToRgb('#FFFFFF')).toEqual([255, 255, 255]);
  });

  test('parses black (#000000) correctly', () => {
    expect(hexToRgb('#000000')).toEqual([0, 0, 0]);
  });

  test('parses a mid-range colour correctly', () => {
    // #2563EB = rgb(37, 99, 235) — primary blue from CTMS light theme
    expect(hexToRgb('#2563EB')).toEqual([37, 99, 235]);
  });

  test('accepts hex without leading hash', () => {
    expect(hexToRgb('FFFFFF')).toEqual([255, 255, 255]);
  });

  test('is case-insensitive', () => {
    expect(hexToRgb('#ffffff')).toEqual([255, 255, 255]);
    expect(hexToRgb('#FFFFFF')).toEqual([255, 255, 255]);
    expect(hexToRgb('#fFfFfF')).toEqual([255, 255, 255]);
  });

  test('throws on a 3-digit shorthand hex', () => {
    expect(() => hexToRgb('#FFF')).toThrow(/invalid hex colour/i);
  });

  test('throws on an 8-digit hex (RGBA)', () => {
    expect(() => hexToRgb('#FFFFFFAA')).toThrow(/invalid hex colour/i);
  });

  test('throws on a non-hex string', () => {
    expect(() => hexToRgb('#ZZZZZZ')).toThrow(/invalid hex colour/i);
  });

  test('throws on an empty string', () => {
    expect(() => hexToRgb('')).toThrow(/invalid hex colour/i);
  });
});

// ── linearise ────────────────────────────────────────────────────────────

describe('linearise', () => {
  test('maps 0 (black channel) to 0', () => {
    expect(linearise(0)).toBe(0);
  });

  test('maps 255 (full-white channel) to 1', () => {
    expect(linearise(255)).toBeCloseTo(1, 5);
  });

  test('uses the linear branch for values ≤ 10 (c/12.92 path)', () => {
    // c = 10/255 ≈ 0.0392 > 0.03928 — but 9/255 ≈ 0.0353 ≤ 0.03928
    const c9bit = 9;
    const expected = (c9bit / 255) / 12.92;
    expect(linearise(c9bit)).toBeCloseTo(expected, 10);
  });

  test('uses the gamma branch for mid values', () => {
    // Mid-grey 128 — ensure gamma path engaged
    const result = linearise(128);
    expect(result).toBeGreaterThan(0.2);
    expect(result).toBeLessThan(0.3);
  });
});

// ── relativeLuminance ─────────────────────────────────────────────────────

describe('relativeLuminance', () => {
  test('white (#FFFFFF) has luminance 1.0', () => {
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1.0, 4);
  });

  test('black (#000000) has luminance 0.0', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0.0, 4);
  });

  test('luminance is always in [0, 1]', () => {
    const colours = ['#FF0000', '#00FF00', '#0000FF', '#888888', '#F9FAFB'];
    for (const hex of colours) {
      const L = relativeLuminance(hex);
      expect(L).toBeGreaterThanOrEqual(0);
      expect(L).toBeLessThanOrEqual(1);
    }
  });

  test('pure green (#00FF00) has higher luminance than pure red (#FF0000)', () => {
    // Green's luminance weight (0.7152) dominates; this is a known WCAG fact
    expect(relativeLuminance('#00FF00')).toBeGreaterThan(relativeLuminance('#FF0000'));
  });
});

// ── contrastRatio ─────────────────────────────────────────────────────────

describe('contrastRatio', () => {
  test('black on white = 21:1 (maximum contrast)', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });

  test('white on white = 1:1 (minimum contrast)', () => {
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  test('is commutative (order of arguments does not affect the result)', () => {
    const fg = '#111827';
    const bg = '#F9FAFB';
    expect(contrastRatio(fg, bg)).toBeCloseTo(contrastRatio(bg, fg), 8);
  });

  test('is always ≥ 1', () => {
    const pairs = [
      ['#111827', '#F9FAFB'],
      ['#60A5FA', '#111827'],
      ['#B91C1C', '#FFFFFF'],
    ];
    for (const [a, b] of pairs) {
      expect(contrastRatio(a, b)).toBeGreaterThanOrEqual(1);
    }
  });

  test('CTMS light theme: color-text on color-bg ≥ 4.5:1', () => {
    // Values from the production light theme
    expect(contrastRatio('#111827', '#F9FAFB')).toBeGreaterThanOrEqual(4.5);
  });

  test('CTMS dark theme: color-text on color-bg ≥ 4.5:1', () => {
    expect(contrastRatio('#F9FAFB', '#111827')).toBeGreaterThanOrEqual(4.5);
  });
});

// ── checkTheme ───────────────────────────────────────────────────────────

describe('checkTheme', () => {
  test('returns passed:true for a fully valid theme', () => {
    const result = checkTheme(makeValidTheme());
    expect(result.passed).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  test('result contains themeName, passed, errors, and checks properties', () => {
    const result = checkTheme(makeValidTheme());
    expect(result).toHaveProperty('themeName', 'test-light');
    expect(result).toHaveProperty('passed');
    expect(result).toHaveProperty('errors');
    expect(result).toHaveProperty('checks');
    expect(Array.isArray(result.checks)).toBe(true);
  });

  test('reports an error for each missing token', () => {
    const theme = makeValidTheme();
    delete theme.tokens['color-bg'];
    delete theme.tokens['color-text'];

    const result = checkTheme(theme);
    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes('--color-bg'))).toBe(true);
    expect(result.errors.some((e) => e.includes('--color-text'))).toBe(true);
  });

  test('reports an error for an empty-string token', () => {
    const theme = makeValidTheme({ tokens: { 'color-bg': '' } });
    const result = checkTheme(theme);
    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes('--color-bg'))).toBe(true);
  });

  test('reports an error for an unknown layout variant', () => {
    const theme  = makeValidTheme({ layout: 'layout-floating' });
    const result = checkTheme(theme);
    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => /layout/i.test(e))).toBe(true);
  });

  test('reports an error when layout is absent', () => {
    const theme  = makeValidTheme({ layout: undefined });
    const result = checkTheme(theme);
    expect(result.passed).toBe(false);
  });

  test('reports an error for an unknown density variant', () => {
    const theme  = makeValidTheme({ density: 'density-ultra-compact' });
    const result = checkTheme(theme);
    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => /density/i.test(e))).toBe(true);
  });

  test('fails when a colour pair produces contrast below 4.5:1', () => {
    // #CCCCCC on #FFFFFF ≈ 1.6:1 — clearly fails paragraph text
    const theme = makeValidTheme({
      tokens: { 'color-text': '#CCCCCC', 'color-bg': '#FFFFFF' },
    });
    const result = checkTheme(theme);
    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => /contrast fail/i.test(e))).toBe(true);
  });

  test('records a check entry for every required token', () => {
    const result = checkTheme(makeValidTheme());
    const tokenChecks = result.checks.filter((c) => c.label.startsWith('Token'));
    expect(tokenChecks.length).toBe(REQUIRED_TOKENS.length);
  });

  test('all check entries have label and passed properties', () => {
    const result = checkTheme(makeValidTheme());
    for (const check of result.checks) {
      expect(check).toHaveProperty('label');
      expect(check).toHaveProperty('passed');
      expect(typeof check.passed).toBe('boolean');
    }
  });
});

// ── checkCatalogue ────────────────────────────────────────────────────────

describe('checkCatalogue', () => {
  test('throws when called with a non-array', () => {
    expect(() => checkCatalogue(null)).toThrow();
    expect(() => checkCatalogue('not-an-array')).toThrow();
  });

  test('throws when called with an empty array', () => {
    expect(() => checkCatalogue([])).toThrow();
  });

  test('returns totalFailures and results for a single valid theme', () => {
    const report = checkCatalogue([makeValidTheme()]);
    expect(report).toHaveProperty('totalFailures', 0);
    expect(report.results).toHaveLength(1);
    expect(report.results[0].passed).toBe(true);
  });

  test('accumulates failures across multiple themes', () => {
    const bad1 = makeValidTheme({ themeName: 'bad-1', layout: 'invalid' });
    const bad2 = makeValidTheme({ themeName: 'bad-2', density: 'invalid' });

    const report = checkCatalogue([bad1, bad2]);
    expect(report.totalFailures).toBeGreaterThan(0);
    expect(report.results.every((r) => r.passed === false)).toBe(true);
  });

  test('full production catalogue has zero failures', () => {
    // This is the integration-level regression test.
    // If a theme is edited in a way that breaks WCAG, this catches it.
    const catalogue = require('../../packages/theme/src/catalogue');
    const report    = checkCatalogue(catalogue);
    expect(report.totalFailures).toBe(0);
    expect(report.results.every((r) => r.passed)).toBe(true);
  });
});

// ── Constants shape ───────────────────────────────────────────────────────

describe('exported constants', () => {
  test('REQUIRED_TOKENS is a non-empty frozen array of strings', () => {
    expect(Array.isArray(REQUIRED_TOKENS)).toBe(true);
    expect(REQUIRED_TOKENS.length).toBeGreaterThan(0);
    // Frozen — should throw in strict mode, but we verify immutability via isFrozen
    expect(Object.isFrozen(REQUIRED_TOKENS)).toBe(true);
    for (const token of REQUIRED_TOKENS) {
      expect(typeof token).toBe('string');
    }
  });

  test('VALID_LAYOUT_VARIANTS includes layout-sidebar and layout-top-nav', () => {
    expect(VALID_LAYOUT_VARIANTS).toContain('layout-sidebar');
    expect(VALID_LAYOUT_VARIANTS).toContain('layout-top-nav');
  });

  test('VALID_DENSITY_VARIANTS includes density-compact and density-comfortable', () => {
    expect(VALID_DENSITY_VARIANTS).toContain('density-compact');
    expect(VALID_DENSITY_VARIANTS).toContain('density-comfortable');
  });

  test('CONTRAST_THRESHOLDS: normal ≥ 4.5, ui ≥ 3.0', () => {
    expect(CONTRAST_THRESHOLDS.normal).toBeGreaterThanOrEqual(4.5);
    expect(CONTRAST_THRESHOLDS.ui).toBeGreaterThanOrEqual(3.0);
  });
});

// ── checkBundleSize (Section 12.3) ──────────────────────────────

describe('checkBundleSize', () => {
  test('passes when bundle is well under the threshold', () => {
    const result = checkBundleSize(2873); // current real-world bundle ~2.8 kB
    expect(result.passed).toBe(true);
    expect(result.actualBytes).toBe(2873);
    expect(result.maxBytes).toBe(MAX_BUNDLE_SIZE_BYTES);
  });

  test('passes when bundle is exactly at the threshold', () => {
    const result = checkBundleSize(MAX_BUNDLE_SIZE_BYTES);
    expect(result.passed).toBe(true);
  });

  test('fails when bundle exceeds the threshold by one byte', () => {
    const result = checkBundleSize(MAX_BUNDLE_SIZE_BYTES + 1);
    expect(result.passed).toBe(false);
  });

  test('fails when bundle greatly exceeds the threshold', () => {
    const result = checkBundleSize(512 * 1024); // 512 kB -- clearly bloated
    expect(result.passed).toBe(false);
  });

  test('label contains kB values', () => {
    const result = checkBundleSize(2873);
    expect(result.label).toMatch(/kb/i);
  });

  test('respects a custom maxBytes override (for testing)', () => {
    const result = checkBundleSize(100, 50);
    expect(result.passed).toBe(false);
    expect(result.maxBytes).toBe(50);
  });

  test('MAX_BUNDLE_SIZE_BYTES is 50 kB', () => {
    expect(MAX_BUNDLE_SIZE_BYTES).toBe(50 * 1024);
  });
});
