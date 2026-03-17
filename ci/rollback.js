'use strict';

/**
 * rollback.js — Moves the 'stable' dist-tag to a previous @ctms/theme version
 * and triggers CI to rebuild and re-upload the CDN bundle (Section 10.2).
 *
 * Usage:
 *   node ci/rollback.js <target-version>
 *
 * Example:
 *   node ci/rollback.js 2.0.1
 *
 * What this does:
 *   1. Validates the target version is published in Verdaccio
 *   2. Moves the 'stable' dist-tag to the target version
 *   3. Rebuilds the all-themes.js bundle from that version
 *   4. Instructs the operator / CI to re-upload to CDN
 *
 * WARNING – rollback side-effects (Section 10.2):
 *   Any theme introduced AFTER the rollback target will disappear from the
 *   catalogue. Users who had that theme selected will revert to the default
 *   on next page load.
 *
 * Requirements:
 *   NODE_AUTH_TOKEN env var must be set (secrets manager in CI, npm login locally)
 *   Verdaccio must be running / reachable
 */

const { execSync } = require('child_process');
const path         = require('path');

const PACKAGE = '@ctms/theme';
const DIST_TAG = 'stable';

// ── CLI arg validation ────────────────────────────────────────────────────────
const [,, targetVersion] = process.argv;

if (!targetVersion) {
  console.error(`Usage: node ci/rollback.js <target-version>\nExample: node ci/rollback.js 2.0.1`);
  process.exit(1);
}

if (!/^\d+\.\d+\.\d+/.test(targetVersion)) {
  console.error(`[rollback] Invalid version format: "${targetVersion}". Expected semver e.g. 2.0.1`);
  process.exit(1);
}

// ── Verify the target version exists in the registry ─────────────────────────
console.log(`[rollback] Checking that ${PACKAGE}@${targetVersion} exists in registry…`);
try {
  execSync(`npm view ${PACKAGE}@${targetVersion} version`, {
    stdio: 'pipe',
    env: { ...process.env },
  });
  console.log(`[rollback] ✓ ${PACKAGE}@${targetVersion} found.`);
} catch {
  console.error(
    `[rollback] ✗ ${PACKAGE}@${targetVersion} not found in registry.\n` +
    `  - Ensure Verdaccio is running.\n` +
    `  - Ensure NODE_AUTH_TOKEN is set.\n` +
    `  - Available versions: npm view ${PACKAGE} versions`
  );
  process.exit(1);
}

// ── Move the stable dist-tag ──────────────────────────────────────────────────
console.log(`\n[rollback] Moving '${DIST_TAG}' tag → ${PACKAGE}@${targetVersion}…`);
try {
  execSync(`npm dist-tag add ${PACKAGE}@${targetVersion} ${DIST_TAG}`, {
    stdio: 'inherit',
    env: { ...process.env },
  });
  console.log(`[rollback] ✓ '${DIST_TAG}' now points to ${PACKAGE}@${targetVersion}.`);
} catch (err) {
  console.error(`[rollback] ✗ Failed to move dist-tag: ${err.message}`);
  process.exit(1);
}

// ── Rebuild the CDN bundle from the rollback version ─────────────────────────
console.log(`\n[rollback] Rebuilding CDN bundle from ${PACKAGE}@${targetVersion}…`);
try {
  execSync('node packages/theme/build/build.js', {
    stdio: 'inherit',
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env },
  });
} catch (err) {
  console.error(`[rollback] ✗ Bundle build failed: ${err.message}`);
  process.exit(1);
}

// ── Done ──────────────────────────────────────────────────────────────────────
console.log(`
[rollback] ✓ Complete.

  Next step — re-upload the rebuilt bundle to CDN:

    Versioned (immutable):
      aws s3 cp packages/theme/dist/all-themes.js \\
        s3://<CDN_BUCKET>/themes/${targetVersion}/all-themes.js \\
        --cache-control "max-age=31536000, immutable"

    Stable (60-second TTL):
      aws s3 cp packages/theme/dist/all-themes.js \\
        s3://<CDN_BUCKET>/themes/stable/all-themes.js \\
        --cache-control "max-age=60"

  Or trigger the CI 'build-bundle' workflow which handles this automatically.

  REMINDER: Themes added after v${targetVersion} are no longer in the catalogue.
  Any user who had a rolled-back theme selected will revert to default on next load.
`);
