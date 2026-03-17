'use strict';

/**
 * build.js — Compiles all themes into a single all-themes.js IIFE bundle
 * for CDN delivery (Section 2.2 / 11.1).
 *
 * Output:
 *   dist/all-themes.js  — browser IIFE; sets window.__CTMS_THEMES__
 *   dist/themes.json    — JSON manifest for tooling
 *
 * CDN upload notes (Section 6):
 *   Versioned URL  /themes/{version}/all-themes.js  → Cache-Control: max-age=31536000, immutable
 *   Stable URL     /themes/stable/all-themes.js     → Cache-Control: max-age=60
 */

const fs        = require('fs');
const path      = require('path');
const catalogue = require('../src/catalogue');
const { checkBundleSize } = require('../../../ci/wcag-lib');

const DIST_DIR  = path.resolve(__dirname, '../dist');
const OUT_FILE  = path.join(DIST_DIR, 'all-themes.js');
const MANIFEST  = path.join(DIST_DIR, 'themes.json');
const PKG       = require('../package.json');

if (!fs.existsSync(DIST_DIR)) {
  fs.mkdirSync(DIST_DIR, { recursive: true });
}

const payload = JSON.stringify(catalogue, null, 2);

const bundle = `/* @ctms/theme v${PKG.version} — auto-generated, do not edit manually */
/* Generated: ${new Date().toISOString()} */
/* Themes: ${catalogue.map((t) => t.themeName).join(', ')} */
(function () {
  'use strict';
  window.__CTMS_THEMES__ = ${payload};
  // Notify the host app (handles deferred / async script loading)
  document.dispatchEvent(
    new CustomEvent('ctms:themes-loaded', { detail: window.__CTMS_THEMES__ })
  );
})();
`;

fs.writeFileSync(OUT_FILE, bundle, 'utf8');
fs.writeFileSync(MANIFEST, payload, 'utf8');

const bundleBytes = Buffer.byteLength(bundle, 'utf8');
console.log(`[build] ${OUT_FILE}  (${catalogue.length} themes, ${bundleBytes} bytes)`);
console.log(`[build] ${MANIFEST}`);

// Section 12.3 — fail the build immediately if the bundle is too large
const sizeResult = checkBundleSize(bundleBytes);
if (!sizeResult.passed) {
  console.error(
    `[build] FAIL: Bundle size ${bundleBytes} bytes exceeds limit of ${sizeResult.maxBytes} bytes.\n` +
    `[build] Reduce the number of themes or minify token values.`
  );
  process.exit(1);
}

console.log(`[build] Size check OK: ${sizeResult.label}`);
console.log('[build] Done.');
