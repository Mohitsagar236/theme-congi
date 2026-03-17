/**
 * @deprecated Use ThemeService.load() from './ThemeService.js' instead.
 * This module is preserved only for emergency rollback. Do not import it
 * in new code. ThemeService encapsulates loading, caching, and validation
 * in a single, tested, event-driven service.
 *
 * theme-loader.js
 * Loads the all-themes.js bundle for the host application.
 *
 * Resolution order (Section 8.2):
 *   1. window.__CTMS_THEMES__ — already set by the <script> tag in index.html
 *   2. Dynamic CDN fetch — injects a <script> tag (respects CSP; no eval)
 *   3. localStorage cache  — CDN fallback on cold load (ctms:token-cache)
 */

const CDN_STABLE_URL = 'https://cdn.example.com/themes/stable/all-themes.js';
const CACHE_KEY      = 'ctms:token-cache';

/**
 * Returns the array of theme definitions.
 * @returns {Promise<Array<Object>>}
 */
export async function loadThemes() {
  // 1. Already loaded synchronously by the <script> tag in index.html
  if (Array.isArray(window.__CTMS_THEMES__) && window.__CTMS_THEMES__.length > 0) {
    return window.__CTMS_THEMES__;
  }

  // 2. Try dynamic inject from the stable CDN URL
  try {
    const themes = await injectBundleScript(CDN_STABLE_URL);
    persistCache(themes);
    return themes;
  } catch (err) {
    console.warn('[theme-loader] CDN unavailable, falling back to localStorage cache.', err);
  }

  // 3. Fall back to the cached bundle (ctms:token-cache — cleared on logout)
  const cached = readCache();
  if (cached) {
    console.warn('[theme-loader] Using cached theme bundle from localStorage.');
    return cached;
  }

  throw new Error('[theme-loader] Cannot load themes: CDN unavailable and no valid cache found.');
}

/**
 * Injects a <script src="url"> element and waits for it to populate
 * window.__CTMS_THEMES__. Uses script injection rather than eval/new Function
 * so it honours the page's Content-Security-Policy.
 * @param {string} url
 * @returns {Promise<Array<Object>>}
 */
function injectBundleScript(url) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-ctms-bundle]`);
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.src = url;
    script.dataset.ctmsBundle = 'true';
    script.onload = () => {
      if (Array.isArray(window.__CTMS_THEMES__) && window.__CTMS_THEMES__.length > 0) {
        resolve(window.__CTMS_THEMES__);
      } else {
        reject(new Error('Bundle loaded but window.__CTMS_THEMES__ was not set'));
      }
    };
    script.onerror = () => reject(new Error(`Failed to load bundle from ${url}`));
    document.head.appendChild(script);
  });
}

/** Persist the theme bundle to localStorage as a CDN fallback. */
function persistCache(themes) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ themes, cachedAt: Date.now() }));
  } catch {
    // Quota exceeded or private browsing — not fatal
  }
}

/** Read the cached bundle. Returns null if absent or unparseable. */
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { themes } = JSON.parse(raw);
    return Array.isArray(themes) && themes.length > 0 ? themes : null;
  } catch {
    return null;
  }
}

/**
 * Clears the token cache. Call this on user logout (Section 5.5).
 */
export function clearThemeCache() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
