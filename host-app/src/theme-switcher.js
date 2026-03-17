/**
 * @deprecated Use ThemeService.apply() from './ThemeService.js' instead.
 * This module is preserved only for emergency rollback. Do not import it
 * in new code. ThemeService handles tokens, classes, persistence, events,
 * and MFE propagation in one atomic, tested operation.
 *
 * theme-switcher.js
 * Applies a theme definition to the document at runtime (Section 3.2 / 12.2).
 *
 *  applyTheme(theme) atomically:
 *    1. Sets all CSS custom properties on document.documentElement
 *    2. Swaps layout class on document.body
 *    3. Swaps density class on document.body
 *    4. Persists the selection to localStorage (ctms:theme-preference)
 *    5. Dispatches 'theme-changed' custom event on window for MFE reactions
 */

const PREFERENCE_KEY        = 'ctms:theme-preference';
const KNOWN_LAYOUT_CLASSES  = ['layout-sidebar', 'layout-top-nav'];
const KNOWN_DENSITY_CLASSES = ['density-compact', 'density-comfortable'];

/**
 * Apply a theme definition to the document.
 * This is the single function all host-app code calls to switch themes.
 * It is idempotent — calling it twice with the same theme is safe.
 *
 * @param {Object} theme  A theme definition from the @ctms/theme catalogue.
 */
export function applyTheme(theme) {
  if (!theme || typeof theme !== 'object') {
    throw new TypeError('[theme-switcher] applyTheme() requires a valid theme object.');
  }

  const root = document.documentElement;
  const body = document.body;

  // 1. Set all CSS custom properties on :root (document.documentElement)
  //    MFEs inherit them automatically through CSS cascade — no MFE redeployment needed.
  for (const [key, value] of Object.entries(theme.tokens)) {
    root.style.setProperty(`--${key}`, value);
  }

  // 2. Atomically swap layout variant class on <body>
  KNOWN_LAYOUT_CLASSES.forEach((cls) => body.classList.remove(cls));
  if (theme.layout) {
    body.classList.add(theme.layout);
  }

  // 3. Atomically swap density class on <body>
  KNOWN_DENSITY_CLASSES.forEach((cls) => body.classList.remove(cls));
  if (theme.density) {
    body.classList.add(theme.density);
  }

  // 4. Persist the selection so it survives page refresh (Section 5.5)
  try {
    localStorage.setItem(PREFERENCE_KEY, theme.themeName);
  } catch {
    // localStorage unavailable (private mode / quota) — not fatal
  }

  // 5. Notify MFEs that need programmatic reactions (e.g. canvas re-renders)
  //    MFEs listen via: window.addEventListener('theme-changed', handler)
  window.dispatchEvent(
    new CustomEvent('theme-changed', {
      detail: { themeName: theme.themeName, theme },
      bubbles: false,
    })
  );
}

/**
 * Returns the persisted theme name, or null if no preference is saved.
 * @returns {string|null}
 */
export function getSavedThemeName() {
  try {
    return localStorage.getItem(PREFERENCE_KEY);
  } catch {
    return null;
  }
}

/**
 * Returns true if the OS prefers dark colour scheme (Section 8.2).
 * @returns {boolean}
 */
export function prefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Clears the saved theme preference. Call this on user logout.
 */
export function clearThemePreference() {
  try {
    localStorage.removeItem(PREFERENCE_KEY);
  } catch {
    // ignore
  }
}
