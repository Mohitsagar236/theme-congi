/**
 * @file ThemeService.js
 * Runtime theme management service for the CTMS host application.
 *
 * This class is the single point of control for everything theme-related at
 * runtime. It owns:
 *   - Bundle loading   (CDN fetch with localStorage fallback)
 *   - Theme resolution (saved preference → OS preference → default light)
 *   - Application      (CSS vars on :root, layout + density classes on body)
 *   - Persistence      (localStorage preference key)
 *   - Event dispatch   (window CustomEvent + iframe postMessage)
 *   - MFE seeding      (iframes receive the full token payload on load)
 *
 * Architecture notes:
 *   - Extends EventTarget — consumers call service.addEventListener('theme-applied', …)
 *     instead of coupling to global window events, which makes the dependency
 *     explicit and the service unit-testable with a fake EventTarget.
 *   - Private class fields (#field) enforce encapsulation at the language level.
 *     No public state leaks; callers can only do what the public API allows.
 *   - A singleton instance (`themeService`) is exported alongside the class.
 *     Import the class only when you need to instantiate a second service
 *     (e.g. in tests with a mock CDN URL).
 *
 * @example
 * // Application bootstrap (main.js):
 * import { themeService } from './ThemeService.js';
 *
 * await themeService.load();
 * themeService.apply(themeService.resolveStartupTheme());
 * themeService.addEventListener('theme-applied', (e) => renderUI(e.detail));
 */

import { logger }              from './logger.js';
import {
  CDN_STABLE_URL,
  STORAGE_KEYS,
  DEFAULT_THEME_LIGHT, DEFAULT_THEME_DARK,
  ALL_LAYOUT_CLASSES, ALL_DENSITY_CLASSES,
  EVENTS, IFRAME_MSG_TYPE, MFE_IFRAME_SELECTOR, BUNDLE_SCRIPT_ATTR,
} from './constants.js';

// ── Custom event detail types ─────────────────────────────────────────────

/**
 * @typedef {object} ThemeAppliedEventDetail
 * @property {import('../../packages/theme/src/types').ThemeDefinition} theme  The newly active theme
 * @property {number} durationMs  Milliseconds taken to apply the theme to the DOM
 */

// ── ThemeService ──────────────────────────────────────────────────────────

export class ThemeService extends EventTarget {
  // ── Private state ──────────────────────────────────────────────────────

  /** @type {import('../../packages/theme/src/types').ThemeDefinition[]} */
  #themes = [];

  /** @type {import('../../packages/theme/src/types').ThemeDefinition | null} */
  #activeTheme = null;

  /** @type {boolean} */
  #loaded = false;

  /** @type {string} */
  #cdnUrl;

  // ── Constructor ────────────────────────────────────────────────────────

  /**
   * @param {{ cdnUrl?: string }} [options]
   */
  constructor({ cdnUrl = CDN_STABLE_URL } = {}) {
    super();
    this.#cdnUrl = cdnUrl;
  }

  // ── Public API ─────────────────────────────────────────────────────────

  /**
   * Loads the theme bundle.
   *
   * Resolution order:
   *   1. window.__CTMS_THEMES__ — pre-populated by a synchronous <script> tag
   *   2. Dynamic CDN script injection from this.#cdnUrl
   *   3. localStorage token cache (ctms:token-cache) as a CDN fallback
   *
   * Idempotent — safe to call more than once; subsequent calls are no-ops.
   *
   * @returns {Promise<void>}
   * @throws {Error} if the bundle cannot be loaded from any source
   */
  async load() {
    if (this.#loaded) {
      logger.debug('ThemeService.load() called after already loaded — skipping.');
      return;
    }

    const t0 = performance.now();

    // 1. Already synchronously populated by the CDN <script> tag in index.html
    if (this.#isValidCatalogue(window.__CTMS_THEMES__)) {
      this.#themes = window.__CTMS_THEMES__;
      logger.info('Theme bundle loaded from window.__CTMS_THEMES__', { count: this.#themes.length });
    } else {
      // 2. Dynamic CDN fetch
      try {
        this.#themes = await this.#fetchBundleViaCdnScript(this.#cdnUrl);
        this.#writeCache(this.#themes);
        logger.info('Theme bundle loaded from CDN', { url: this.#cdnUrl, count: this.#themes.length });
      } catch (cdnErr) {
        // 3. localStorage fallback
        logger.warn('CDN bundle unavailable, trying localStorage cache', { error: cdnErr.message });
        const cached = this.#readCache();
        if (!cached) {
          throw new Error(
            'ThemeService.load(): bundle unavailable from CDN and no valid localStorage cache found.'
          );
        }
        this.#themes = cached;
        logger.warn('Using cached theme bundle from localStorage', { count: this.#themes.length });
      }
    }

    // Expose on window so MFEs can discover the catalogue without a network call
    window.__CTMS_THEMES__ = this.#themes;
    this.#loaded = true;

    const durationMs = Math.round(performance.now() - t0);
    logger.debug('ThemeService.load() complete', { durationMs });
  }

  /**
   * Determines the theme that should be active on startup.
   *
   * Priority (Section 8.2):
   *   1. Saved user preference in localStorage
   *   2. OS prefers-color-scheme (dark → dark theme, else light theme)
   *   3. First theme in the catalogue as the absolute fallback
   *
   * @returns {import('../../packages/theme/src/types').ThemeDefinition}
   * @throws {Error} if load() has not been called yet
   */
  resolveStartupTheme() {
    this.#assertLoaded('resolveStartupTheme');

    const savedName  = this.getSavedPreference();
    const savedTheme = savedName ? this.#findByName(savedName) : null;
    if (savedTheme) return savedTheme;

    const osDefault  = window.matchMedia('(prefers-color-scheme: dark)').matches
      ? DEFAULT_THEME_DARK
      : DEFAULT_THEME_LIGHT;
    const osTheme    = this.#findByName(osDefault);
    if (osTheme) return osTheme;

    // Last resort — first theme in the catalogue
    return this.#themes[0];
  }

  /**
   * Applies a theme by name or by passing a ThemeDefinition object directly.
   * The operation is atomic — CSS vars, layout class, and density class are
   * all updated in a single synchronous pass to prevent visual flicker.
   *
   * Post-apply steps (also synchronous):
   *   - Saves the selection to localStorage
   *   - Dispatches 'theme-applied' on this service (for main.js listeners)
   *   - Dispatches 'theme-changed' on window (for MFE same-document listeners)
   *   - Sends postMessage to all [data-mfe] iframes
   *
   * @param {string | import('../../packages/theme/src/types').ThemeDefinition} themeOrName
   * @returns {void}
   * @throws {Error} if load() has not been called, or if the theme is not found
   */
  apply(themeOrName) {
    this.#assertLoaded('apply');

    const theme = typeof themeOrName === 'string'
      ? this.#findByName(themeOrName)
      : themeOrName;

    if (!theme) {
      throw new Error(`ThemeService.apply(): theme "${themeOrName}" not found in catalogue.`);
    }

    const t0 = performance.now();

    this.#setDocumentTokens(theme);
    this.#setBodyClasses(theme);
    this.#savePreference(theme.themeName);

    this.#activeTheme = theme;

    const durationMs = Math.round(performance.now() - t0);
    logger.debug('Theme applied', { themeName: theme.themeName, durationMs });

    // Notify local listeners (same document — e.g. main.js renderTokenGrid)
    this.dispatchEvent(
      new CustomEvent('theme-applied', {
        detail: /** @type {ThemeAppliedEventDetail} */ ({ theme, durationMs }),
      })
    );

    // Notify MFEs in the same browsing context (non-iframe usage)
    window.dispatchEvent(
      new CustomEvent(EVENTS.THEME_APPLIED, {
        detail: { themeName: theme.themeName, theme },
        bubbles: false,
      })
    );

    // Notify MFE iframes (separate browsing contexts — need full token payload)
    this.#notifyMfeFrames(theme);
  }

  /**
   * Returns every theme in the loaded catalogue.
   * @returns {ReadonlyArray<import('../../packages/theme/src/types').ThemeDefinition>}
   */
  getAll() {
    return Object.freeze([...this.#themes]);
  }

  /**
   * Returns the currently active theme, or null before the first apply().
   * @returns {import('../../packages/theme/src/types').ThemeDefinition | null}
   */
  getActive() {
    return this.#activeTheme;
  }

  /**
   * Reads the persisted theme name from localStorage.
   * Returns null if no preference has been saved.
   * @returns {string | null}
   */
  getSavedPreference() {
    try {
      return localStorage.getItem(STORAGE_KEYS.THEME_PREFERENCE);
    } catch {
      return null;
    }
  }

  /**
   * Wires load-event listeners on every [data-mfe] iframe so that frames
   * which load *after* apply() has already run still receive the active theme.
   * Call this once during application bootstrap, after load() and apply().
   * @returns {void}
   */
  seedMfeIframes() {
    this.#assertLoaded('seedMfeIframes');
    const frames = document.querySelectorAll(MFE_IFRAME_SELECTOR);
    frames.forEach((frame) => {
      frame.addEventListener('load', () => {
        const current = this.#activeTheme;
        if (!current) return;
        try {
          frame.contentWindow.postMessage(this.#buildIframeMessage(current), window.location.origin);
        } catch {
          // Frame unreachable (different origin, sandboxed) — silently skip
        }
      });
    });
    logger.debug('MFE iframe seeding wired', { frameCount: frames.length });
  }

  /**
   * Removes the cached token bundle from localStorage.
   * Call this on user logout (Section 5.5).
   * @returns {void}
   */
  clearCache() {
    try {
      localStorage.removeItem(STORAGE_KEYS.TOKEN_CACHE);
    } catch {
      // localStorage unavailable — not fatal
    }
  }

  /**
   * Removes the saved theme preference from localStorage.
   * Call this on user logout alongside clearCache().
   * @returns {void}
   */
  clearPreference() {
    try {
      localStorage.removeItem(STORAGE_KEYS.THEME_PREFERENCE);
    } catch {
      // localStorage unavailable — not fatal
    }
  }

  // ── Private helpers ────────────────────────────────────────────────────

  /**
   * Sets every CSS custom property defined in theme.tokens onto
   * document.documentElement (:root), making them globally available via
   * the CSS cascade without any JavaScript in child components.
   *
   * @param {import('../../packages/theme/src/types').ThemeDefinition} theme
   */
  #setDocumentTokens(theme) {
    const root = document.documentElement;
    for (const [key, value] of Object.entries(theme.tokens)) {
      root.style.setProperty(`--${key}`, value);
    }
  }

  /**
   * Atomically swaps layout and density classes on document.body.
   * Removes all known variants first to prevent class accumulation.
   *
   * @param {import('../../packages/theme/src/types').ThemeDefinition} theme
   */
  #setBodyClasses(theme) {
    const { classList } = document.body;
    ALL_LAYOUT_CLASSES.forEach((cls)  => classList.remove(cls));
    ALL_DENSITY_CLASSES.forEach((cls) => classList.remove(cls));
    if (theme.layout)  classList.add(theme.layout);
    if (theme.density) classList.add(theme.density);
  }

  /**
   * Persists the user's theme preference to localStorage.
   * Failures are silently swallowed (private browsing / quota exceeded).
   *
   * @param {string} themeName
   */
  #savePreference(themeName) {
    try {
      localStorage.setItem(STORAGE_KEYS.THEME_PREFERENCE, themeName);
    } catch {
      // Not fatal — the theme still applies; it just won't survive a page reload
    }
  }

  /**
   * Sends the full theme payload to all [data-mfe] iframes.
   * CSS custom properties set on the host document do NOT propagate across
   * iframe boundaries, so we must explicitly replicate them.
   *
   * Security: target origin is window.location.origin (not '*').
   *
   * @param {import('../../packages/theme/src/types').ThemeDefinition} theme
   */
  #notifyMfeFrames(theme) {
    const msg    = this.#buildIframeMessage(theme);
    const origin = window.location.origin;
    document.querySelectorAll(MFE_IFRAME_SELECTOR).forEach((frame) => {
      try {
        frame.contentWindow.postMessage(msg, origin);
      } catch {
        // Frame not yet accessible — seedMfeIframes() will send on its load event
      }
    });
  }

  /**
   * Builds the postMessage payload sent to MFE iframes.
   *
   * @param {import('../../packages/theme/src/types').ThemeDefinition} theme
   * @returns {{ type: string, themeName: string, tokens: object, layout: string, density: string }}
   */
  #buildIframeMessage(theme) {
    return {
      type:      IFRAME_MSG_TYPE,
      themeName: theme.themeName,
      tokens:    theme.tokens,
      layout:    theme.layout,
      density:   theme.density,
    };
  }

  /**
   * Injects a <script src="url"> into the document head and resolves once
   * window.__CTMS_THEMES__ is populated. Uses script injection rather than
   * fetch + eval so the request honours the page's Content-Security-Policy.
   *
   * @param {string} url
   * @returns {Promise<import('../../packages/theme/src/types').ThemeDefinition[]>}
   */
  #fetchBundleViaCdnScript(url) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[${BUNDLE_SCRIPT_ATTR}]`);
      if (existing) existing.remove();

      const script = document.createElement('script');
      script.src = url;
      script.setAttribute(BUNDLE_SCRIPT_ATTR, 'true');
      script.onload = () => {
        if (this.#isValidCatalogue(window.__CTMS_THEMES__)) {
          resolve(window.__CTMS_THEMES__);
        } else {
          reject(new Error(`Script at ${url} loaded but window.__CTMS_THEMES__ is missing or empty.`));
        }
      };
      script.onerror = () => reject(new Error(`Failed to fetch theme bundle from ${url}`));
      document.head.appendChild(script);
    });
  }

  /**
   * Writes the theme catalogue to localStorage as a CDN fallback.
   * @param {import('../../packages/theme/src/types').ThemeDefinition[]} themes
   */
  #writeCache(themes) {
    try {
      localStorage.setItem(
        STORAGE_KEYS.TOKEN_CACHE,
        JSON.stringify({ themes, cachedAt: Date.now() })
      );
    } catch {
      // Quota exceeded or private mode — not fatal
    }
  }

  /**
   * Reads the cached catalogue from localStorage.
   * Returns null if absent, unreadable, or structurally invalid.
   * @returns {import('../../packages/theme/src/types').ThemeDefinition[] | null}
   */
  #readCache() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TOKEN_CACHE);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return this.#isValidCatalogue(parsed?.themes) ? parsed.themes : null;
    } catch {
      return null;
    }
  }

  /**
   * Finds a theme by name. Does not throw — returns undefined on miss so
   * callers can decide whether to fall back or error out.
   *
   * @param {string} name
   * @returns {import('../../packages/theme/src/types').ThemeDefinition | undefined}
   */
  #findByName(name) {
    return this.#themes.find((t) => t.themeName === name);
  }

  /**
   * Narrows an unknown value to a non-empty ThemeDefinition array.
   * @param {unknown} value
   * @returns {value is import('../../packages/theme/src/types').ThemeDefinition[]}
   */
  #isValidCatalogue(value) {
    return Array.isArray(value) && value.length > 0;
  }

  /**
   * Guards against calling public methods before load() completes.
   * @param {string} methodName
   * @throws {Error}
   */
  #assertLoaded(methodName) {
    if (!this.#loaded) {
      throw new Error(
        `ThemeService.${methodName}(): call load() first and await its resolution.`
      );
    }
  }
}

// ── Singleton instance ────────────────────────────────────────────────────
//
// Export a pre-configured singleton for use in main.js and other app modules.
// Import the class directly only when you need to instantiate with a different
// CDN URL (e.g. tests, dev servers, or a staged environment).

export const themeService = new ThemeService();
