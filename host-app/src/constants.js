/**
 * @file constants.js
 * Application-wide constants for the CTMS host application.
 *
 * Single source of truth for every magic string used at runtime.
 * Never read this file from a micro-frontend — MFEs receive theme
 * data via postMessage and CSS inheritance, not by importing JS.
 *
 * Usage:
 *   import { STORAGE_KEYS, LAYOUT_CLASSES, EVENTS } from './constants.js';
 */

// ── CDN endpoints (Section 6) ─────────────────────────────────────────────

/**
 * Stable CDN URL — 60-second TTL.
 * The host app MUST always load from this URL, never from a versioned URL.
 * The no-redeploy guarantee depends entirely on this (Section 12.2).
 */
const IS_LOCAL_DEV = (() => {
  try {
    const { hostname } = window.location;
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.startsWith('192.168.');
  } catch {
    return false;
  }
})();

/**
 * Runtime bundle URL.
 * - Local development: serve directly from workspace build output.
 * - Deployed environments: use the stable CDN URL (60s TTL).
 */
export const CDN_STABLE_URL = IS_LOCAL_DEV
  ? '/packages/theme/dist/all-themes.js'
  : 'https://cdn.example.com/themes/stable/all-themes.js';

// ── localStorage keys (Section 5.5) ──────────────────────────────────────

/**
 * @readonly
 * @enum {string}
 */
export const STORAGE_KEYS = Object.freeze({
  /** Name of the user's currently selected theme (e.g. 'dark'). NOT cleared on logout. */
  THEME_PREFERENCE: 'ctms:theme-preference',
  /** Serialised theme bundle cached as CDN fallback. Cleared on logout. */
  TOKEN_CACHE:      'ctms:token-cache',
});

// ── Default theme names (Section 8.2) ────────────────────────────────────

export const DEFAULT_THEME_LIGHT = 'light';
export const DEFAULT_THEME_DARK  = 'dark';

// ── Layout CSS class names (Section 5.2) ─────────────────────────────────

/**
 * All recognised structural layout class names.
 * Applied atomically to <body> by ThemeService on every theme change.
 *
 * @readonly
 * @enum {string}
 */
export const LAYOUT_CLASSES = Object.freeze({
  SIDEBAR: 'layout-sidebar',
  TOP_NAV: 'layout-top-nav',
});

/** Array form — used to strip all layout classes before applying the new one. */
export const ALL_LAYOUT_CLASSES = Object.freeze(Object.values(LAYOUT_CLASSES));

// ── Density CSS class names (Section 5.2) ────────────────────────────────

/**
 * All recognised density class names.
 * Applied atomically to <body> by ThemeService on every theme change.
 *
 * @readonly
 * @enum {string}
 */
export const DENSITY_CLASSES = Object.freeze({
  COMPACT:     'density-compact',
  COMFORTABLE: 'density-comfortable',
});

/** Array form — used to strip all density classes before applying the new one. */
export const ALL_DENSITY_CLASSES = Object.freeze(Object.values(DENSITY_CLASSES));

// ── Custom event names ────────────────────────────────────────────────────

/**
 * Application custom event names.
 * ThemeService dispatches these on window and on itself (EventTarget).
 * MFEs listen on window for programmatic reactions (canvas re-renders, etc).
 *
 * @readonly
 * @enum {string}
 */
export const EVENTS = Object.freeze({
  /** Dispatched on window after a theme has been applied to the document. */
  THEME_APPLIED:  'theme-changed',
  /** Dispatched by the CDN bundle script when it has finished populating window.__CTMS_THEMES__. */
  THEMES_LOADED:  'ctms:themes-loaded',
});

// ── postMessage protocol ──────────────────────────────────────────────────

/** postMessage type identifier for theme update messages sent to MFE iframes. */
export const IFRAME_MSG_TYPE = 'ctms:theme-changed';

/** CSS query selector for MFE iframes that participate in theme seeding. */
export const MFE_IFRAME_SELECTOR = 'iframe[data-mfe]';

/** data attribute used to tag the CDN bundle <script> element in the DOM. */
export const BUNDLE_SCRIPT_ATTR = 'data-ctms-bundle';
