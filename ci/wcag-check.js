'use strict';

/**
 * @file wcag-check.js
 * CI gate -- WCAG 2.2 AA compliance runner for the theme catalogue.
 *
 * Responsibilities (this file only):
 *   1. Load the catalogue
 *   2. Delegate all calculations to wcag-lib (pure, testable module)
 *   3. Check the compiled bundle does not exceed the size threshold (Section 12.3)
 *   4. Format and print results to stdout / stderr
 *   5. Exit with code 0 (all pass) or 1 (any failure) for CI integration
 *
 * This file intentionally contains NO calculation logic. Every algorithm
 * lives in wcag-lib.js so it can be unit-tested independently.
 *
 * Exit codes:
 *   0  All themes pass -- publish is unblocked
 *   1  One or more themes fail -- publish is BLOCKED
 */

const fs             = require('fs');
const path           = require('path');
const catalogue      = require('../packages/theme/src/catalogue');
const { checkCatalogue, checkBundleSize } = require('./wcag-lib');

// -- Formatting helpers --

const RESET  = '\x1b[0m';
const GREEN  = '\x1b[32m';
const RED    = '\x1b[31m';
const BOLD   = '\x1b[1m';
const DIM    = '\x1b[2m';

const PASS = (msg) => console.log(`  ${GREEN}✓${RESET}  ${msg}`);
const FAIL = (msg) => console.error(`  ${RED}✗${RESET}  ${msg}`);
const HR   = ()    => console.log(`${DIM}${'-'.repeat(60)}${RESET}`);

/** Prints the full structured result for one theme. */
function printThemeResult(result) {
  console.log(`\n${BOLD}-- Theme: ${result.themeName}${RESET}`);
  HR();
  for (const check of result.checks) {
    (check.passed ? PASS : FAIL)(check.label);
  }
}

// -- Run --

console.log(`\n${BOLD}${'='.repeat(60)}${RESET}`);
console.log(`  ${BOLD}CTMS -- WCAG 2.2 AA Theme Catalogue Check${RESET}`);
console.log(`${BOLD}${'='.repeat(60)}${RESET}`);
console.log(`  Themes : ${catalogue.map((t) => t.themeName).join(', ')}`);
console.log(`  Count  : ${catalogue.length}`);

let report;
try {
  report = checkCatalogue(catalogue);
} catch (err) {
  console.error(`\n${RED}[CI] Fatal error running catalogue check:${RESET}`, err.message);
  process.exit(1);
}

for (const result of report.results) {
  printThemeResult(result);
}

console.log(`\n${BOLD}${'='.repeat(60)}${RESET}`);
console.log(`  Themes checked : ${report.results.length}`);
console.log(`  Total failures : ${report.totalFailures}`);

if (report.totalFailures > 0) {
  console.error(`\n${RED}${BOLD}  [CI] WCAG checks FAILED -- publish is BLOCKED.${RESET}\n`);
  process.exit(1);
} else {
  console.log(`\n${GREEN}${BOLD}  [CI] All WCAG 2.2 AA checks PASSED -- publish unblocked.${RESET}\n`);
}

// -- Bundle size gate (Section 12.3) --

const DIST_BUNDLE = path.resolve(__dirname, '../packages/theme/dist/all-themes.js');

console.log(`\n${BOLD}${'='.repeat(60)}${RESET}`);
console.log(`  ${BOLD}CTMS -- Bundle Size Check${RESET}`);
console.log(`${BOLD}${'='.repeat(60)}${RESET}`);

let bundleCheckPassed = true;
if (!fs.existsSync(DIST_BUNDLE)) {
  console.warn(`  ${DIM}Bundle not built yet — run npm run build first. Size check skipped.${RESET}`);
} else {
  const bundleBytes  = Buffer.byteLength(fs.readFileSync(DIST_BUNDLE, 'utf8'), 'utf8');
  const sizeResult   = checkBundleSize(bundleBytes);
  bundleCheckPassed  = sizeResult.passed;
  (sizeResult.passed ? PASS : FAIL)(sizeResult.label);
  if (!sizeResult.passed) {
    console.error(
      `\n${RED}${BOLD}  [CI] Bundle size EXCEEDED -- optimise the catalogue before publishing.${RESET}\n`
    );
  }
}

// -- Final exit --

if (report.totalFailures > 0 || !bundleCheckPassed) {
  process.exit(1);
} else {
  console.log(`\n${GREEN}${BOLD}  [CI] All CI checks PASSED -- publish unblocked.${RESET}\n`);
  process.exit(0);
}
