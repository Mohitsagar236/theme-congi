/**
 * @file types.d.ts
 * Canonical TypeScript type declarations for the @ctms/theme package.
 *
 * These types are the single authoritative contract between:
 *   - The theme package (source of truth for all definitions)
 *   - The CI WCAG gate (validates every definition meets the contract)
 *   - The host application (consumes definitions at runtime)
 *   - Every MFE (inherits tokens via CSS; must never depend on JS types directly)
 *
 * Consumers using TypeScript can reference these via:
 *   import type { ThemeDefinition } from '@ctms/theme';
 */

// ── Token categories (Section 5.2) ────────────────────────────────────────

/** All required CSS custom property names, grouped by category. */
export interface TokenSet {
  // Colour
  'color-bg':         string;
  'color-surface':    string;
  'color-text':       string;
  'color-text-muted': string;
  'color-primary':    string;
  'color-error':      string;
  'color-success':    string;
  'color-border':     string;
  'color-focus':      string;

  // Typography
  'font-family-base': string;
  'font-size-base':   string;
  'line-height-base': string;

  // Spacing
  'spacing-unit':    string;
  'card-padding':    string;
  'container-width': string;

  // Layout dimensions (applied as CSS variables)
  'sidebar-width': string;
  'header-height': string;

  /** Allow teams to extend with additional tokens beyond the required set. */
  [customToken: string]: string;
}

/** Structural layout variants — applied as class names on <body> (not CSS vars). */
export type LayoutVariant = 'layout-sidebar' | 'layout-top-nav';

/** Component-density variants — applied as class names on <body> (not CSS vars). */
export type DensityVariant = 'density-compact' | 'density-comfortable';

/** Human-readable metadata displayed in the theme selector UI. */
export interface ThemeMeta {
  /** Display label shown in the dropdown (e.g. 'Ocean Compact'). */
  label: string;
  /** One-line description shown in extended UI or tooling. */
  description: string;
}

// ── Core theme definition ─────────────────────────────────────────────────

/**
 * A complete theme definition as stored in the catalogue.
 *
 * One theme definition covers colour, typography, spacing, layout, and density.
 * Switching themes is therefore a single atomic operation that changes every
 * visual and structural dimension of the application simultaneously.
 */
export interface ThemeDefinition {
  /** Machine-readable, URL-safe identifier. Used as the localStorage key value. */
  themeName: string;
  /** Human-readable metadata for UI / tooling. */
  meta: ThemeMeta;
  /** Full set of CSS custom property values for this theme. */
  tokens: TokenSet;
  /** Structural layout class applied to <body> on theme activation. */
  layout: LayoutVariant;
  /** Component density class applied to <body> on theme activation. */
  density: DensityVariant;
}

/** The full ordered array of available themes shipped in the catalogue. */
export type ThemeCatalogue = ThemeDefinition[];

// ── Validation results ────────────────────────────────────────────────────

/** Result of a single named check within a theme validation run. */
export interface CheckResult {
  /** Human-readable label describing what was checked. */
  label: string;
  /** Whether this individual check passed. */
  passed: boolean;
}

/** Contrast check result with full numeric detail for reporting. */
export interface ContrastCheckResult extends CheckResult {
  fgToken:  string;
  bgToken:  string;
  fgValue:  string;
  bgValue:  string;
  ratio:    number;
  required: number;
}

/** Aggregated result of running all checks against a single theme definition. */
export interface ThemeValidationResult {
  themeName: string;
  /** True only if every check (token completeness, layout, density, contrast) passed. */
  passed: boolean;
  /** Ordered list of human-readable error messages. Empty when passed === true. */
  errors: string[];
  /** Full list of every individual check result, for detailed reporting. */
  checks: CheckResult[];
}

/** Aggregated result of running validation across the full catalogue. */
export interface CatalogueValidationResult {
  /** Sum of error counts across all themes. 0 means the catalogue is publishable. */
  totalFailures: number;
  /** Per-theme validation results in catalogue order. */
  results: ThemeValidationResult[];
}

// ── Runtime theme message (host ↔ MFE) ───────────────────────────────────

/**
 * Payload sent via postMessage from the host application to MFE iframes.
 * MFEs apply this to their own document root — CSS variables do not cross
 * iframe boundaries.
 */
export interface ThemeChangedMessage {
  type:      'ctms:theme-changed';
  themeName: string;
  tokens:    TokenSet;
  layout:    LayoutVariant;
  density:   DensityVariant;
}

// ── Global window augmentation ────────────────────────────────────────────

declare global {
  interface Window {
    /**
     * Set by the all-themes.js CDN bundle.
     * The host application reads this on startup; MFEs must NOT read it directly
     * (they receive themes via postMessage from the host).
     */
    __CTMS_THEMES__?: ThemeCatalogue;
  }
}
