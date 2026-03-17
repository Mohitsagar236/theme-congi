'use strict';

/**
 * @file catalogue.test.js
 * Unit + integration tests for the @ctms/theme catalogue.
 *
 * These tests act as a living contract for the theme package.
 * Any theme added to the catalogue must pass all assertions here before
 * the PR can be merged. If you are adding a theme and a test fails, fix
 * the theme — do not weaken the assertion.
 */

const catalogue                    = require('../catalogue');
const { checkTheme, checkCatalogue, REQUIRED_TOKENS } = require('../../../../ci/wcag-lib');
const { validateTheme, validateCatalogue }            = require('../validate');

// ── Catalogue structure ───────────────────────────────────────────────────

describe('Catalogue structure', () => {
  test('exports a non-empty array', () => {
    expect(Array.isArray(catalogue)).toBe(true);
    expect(catalogue.length).toBeGreaterThan(0);
  });

  test('every entry has a unique themeName', () => {
    const names = catalogue.map((t) => t.themeName);
    const unique = new Set(names);
    expect(unique.size).toBe(names.length);
  });

  test('every entry has a string themeName', () => {
    for (const theme of catalogue) {
      expect(typeof theme.themeName).toBe('string');
      expect(theme.themeName.length).toBeGreaterThan(0);
    }
  });

  test('every entry has a meta.label string', () => {
    for (const theme of catalogue) {
      expect(theme.meta).toBeDefined();
      expect(typeof theme.meta.label).toBe('string');
      expect(theme.meta.label.length).toBeGreaterThan(0);
    }
  });

  test('every entry has a meta.description string', () => {
    for (const theme of catalogue) {
      expect(typeof theme.meta.description).toBe('string');
      expect(theme.meta.description.length).toBeGreaterThan(0);
    }
  });
});

// ── Token completeness ────────────────────────────────────────────────────

describe('Token completeness', () => {
  // Generates one test per (theme, token) pair so that failures are precise
  for (const theme of catalogue) {
    describe(`Theme: ${theme.themeName}`, () => {
      for (const token of REQUIRED_TOKENS) {
        test(`declares --${token}`, () => {
          const value = theme.tokens?.[token];
          expect(value).toBeDefined();
          expect(value).not.toBeNull();
          expect(value).not.toBe('');
        });
      }
    });
  }
});

// ── Layout and density ────────────────────────────────────────────────────

describe('Layout and density variants', () => {
  const VALID_LAYOUTS   = ['layout-sidebar', 'layout-top-nav'];
  const VALID_DENSITIES = ['density-compact', 'density-comfortable'];

  for (const theme of catalogue) {
    test(`${theme.themeName}: layout is a recognised variant`, () => {
      expect(VALID_LAYOUTS).toContain(theme.layout);
    });

    test(`${theme.themeName}: density is a recognised variant`, () => {
      expect(VALID_DENSITIES).toContain(theme.density);
    });
  }
});

// ── WCAG 2.2 AA compliance ────────────────────────────────────────────────

describe('WCAG 2.2 AA compliance', () => {
  for (const theme of catalogue) {
    test(`${theme.themeName}: passes all contrast and token checks`, () => {
      const result = checkTheme(theme);
      // Stringify errors so that Jest prints them on failure
      expect(result.errors).toEqual([]);
      expect(result.passed).toBe(true);
    });
  }

  test('checkCatalogue reports zero total failures across all themes', () => {
    const report = checkCatalogue(catalogue);
    expect(report.totalFailures).toBe(0);
  });
});

// ── Public validateTheme API ──────────────────────────────────────────────

describe('validateTheme', () => {
  test('returns valid:true for every catalogue theme', () => {
    for (const theme of catalogue) {
      const result = validateTheme(theme);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    }
  });

  test('returns valid:false for a null argument', () => {
    const result = validateTheme(null);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('returns valid:false for an object missing themeName', () => {
    const result = validateTheme({ tokens: {} });
    expect(result.valid).toBe(false);
  });

  test('result always has valid, errors, and warnings properties', () => {
    const result = validateTheme(catalogue[0]);
    expect(result).toHaveProperty('valid');
    expect(result).toHaveProperty('errors');
    expect(result).toHaveProperty('warnings');
    expect(Array.isArray(result.errors)).toBe(true);
    expect(Array.isArray(result.warnings)).toBe(true);
  });
});

// ── Public validateCatalogue API ──────────────────────────────────────────

describe('validateCatalogue', () => {
  test('returns valid:true for the full production catalogue', () => {
    const report = validateCatalogue(catalogue);
    expect(report.valid).toBe(true);
    expect(report.results.every((r) => r.valid)).toBe(true);
  });

  test('throws on an empty array', () => {
    expect(() => validateCatalogue([])).toThrow();
  });

  test('result.results has one entry per theme', () => {
    const report = validateCatalogue(catalogue);
    expect(report.results).toHaveLength(catalogue.length);
  });

  test('every result entry carries a themeName', () => {
    const report = validateCatalogue(catalogue);
    for (const entry of report.results) {
      expect(typeof entry.themeName).toBe('string');
      expect(entry.themeName.length).toBeGreaterThan(0);
    }
  });
});
