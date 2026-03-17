/**
 * @file main.js
 * Host application bootstrap — thin orchestrator.
 *
 * Sole responsibilities of this file:
 *   1. Await ThemeService.load() and handle catastrophic failure
 *   2. Resolve and apply the startup theme
 *   3. Populate the theme-selector dropdown
 *   4. Render the token preview grid on theme changes
 *   5. Expose logout helper (clears session-scoped localStorage keys)
 *
 * There is intentionally zero theme logic here. All state, loading, applying,
 * persisting, and event dispatching live in ThemeService. main.js only calls
 * the public API and updates the DOM in response to 'theme-applied' events.
 *
 * Adding a feature? Ask:
 *   Is it theme logic?       → ThemeService.js
 *   Is it a UI response?     → here
 */

import { themeService } from './ThemeService.js';
import { logger }       from './logger.js';

// ── Bootstrap ─────────────────────────────────────────────────────────────

async function init() {
  try {
    await themeService.load();
  } catch (err) {
    logger.error('Theme bundle unavailable — application cannot start', { message: err.message });
    renderBannerError('Could not load themes. Please check your connection and refresh.');
    return;
  }

  // Apply the correct startup theme (saved pref → OS pref → default light)
  const startupTheme = themeService.resolveStartupTheme();
  themeService.apply(startupTheme);

  // Populate selector from the live catalogue (never hardcoded — Section 12.2)
  populateDropdown(themeService.getAll(), startupTheme.themeName);

  // Render the initial token grid
  renderTokenGrid(themeService.getActive());

  // Wire iframe seeding for MFEs that load asynchronously after apply()
  themeService.seedMfeIframes();

  // Keep the token grid and header label in sync on every subsequent theme change
  themeService.addEventListener('theme-applied', (event) => {
    renderTokenGrid(event.detail.theme);
  });

  logger.info('Host app initialised', { startupTheme: startupTheme.themeName });
}

// ── Dropdown ───────────────────────────────────────────────────────────────

/**
 * Populates the <select id="theme-select"> from the live catalogue.
 * List is driven entirely by the CDN bundle — never hardcoded (Section 12.2).
 *
 * @param {ReadonlyArray<object>} themes      All loaded theme definitions
 * @param {string}               activeName  themeName of the startup theme
 */
function populateDropdown(themes, activeName) {
  const select = document.getElementById('theme-select');
  if (!select) return;

  select.innerHTML = '';

  for (const theme of themes) {
    const option       = document.createElement('option');
    option.value       = theme.themeName;
    option.textContent = theme.meta.label;
    option.selected    = theme.themeName === activeName;
    select.appendChild(option);
  }

  select.addEventListener('change', () => {
    try {
      themeService.apply(select.value);
    } catch (err) {
      logger.error('Failed to apply selected theme', {
        themeName: select.value,
        message:   err.message,
      });
    }
  });
}

// ── Token preview grid ─────────────────────────────────────────────────────

/**
 * Renders all tokens for the active theme in #token-grid.
 * Builds into a DocumentFragment before updating the DOM to avoid per-row reflow.
 *
 * @param {object | null} theme  Active ThemeDefinition, or null before first apply
 */
function renderTokenGrid(theme) {
  if (!theme) return;

  const grid = document.getElementById('token-grid');
  if (!grid) return;

  const fragment = document.createDocumentFragment();

  for (const [key, value] of Object.entries(theme.tokens)) {
    const item = document.createElement('div');
    item.className = 'token-item';
    item.setAttribute('role', 'listitem');

    const isColour = key.startsWith('color-') && /^#[0-9a-fA-F]{6}$/.test(value);
    const swatch   = isColour
      ? `<span class="token-swatch" style="background:${value}" aria-hidden="true"></span>`
      : '';

    // Security note: token values come exclusively from the theme catalogue
    // (a build-time artefact vetted by the WCAG CI gate). They are hex codes,
    // font names, and dimension strings — never user-supplied input.
    item.innerHTML = `${swatch}
      <span class="token-name">--${key}</span>
      <span class="token-value">${value}</span>`;

    fragment.appendChild(item);
  }

  grid.innerHTML = '';
  grid.appendChild(fragment);

  const label = document.getElementById('active-theme-label');
  if (label) label.textContent = theme.meta.label;
}

// ── Error banner ───────────────────────────────────────────────────────────

/**
 * Renders a non-dismissable error banner at the top of the page.
 * Used only when the bundle cannot load — the app is in an indeterminate state.
 *
 * @param {string} message  User-facing message. Must not contain HTML.
 */
function renderBannerError(message) {
  const banner = document.createElement('div');
  banner.setAttribute('role', 'alert');
  banner.className   = 'banner-error';
  banner.textContent = message; // textContent prevents XSS
  document.body.prepend(banner);
}

// ── Logout helper ──────────────────────────────────────────────────────────

/**
 * Clears all session-scoped theme localStorage keys on user logout.
 * Import and call this from your auth / session management code.
 *
 * Cleared on logout  : ctms:token-cache
 * NOT cleared        : ctms:theme-preference  (user preference, survives logout)
 */
export function onLogout() {
  themeService.clearCache();
  logger.info('Theme cache cleared on logout');
}

// ── Entry point ────────────────────────────────────────────────────────────

init();
