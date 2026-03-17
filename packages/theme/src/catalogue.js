'use strict';

const light        = require('./themes/light');
const dark         = require('./themes/dark');
const oceanCompact = require('./themes/ocean-compact');

/**
 * The full theme catalogue.
 * All themes are versioned as a unit — bump @ctms/theme to add, remove,
 * or update entries. The build script consumes this array to produce the
 * CDN bundle (all-themes.js).
 *
 * Never delete old @ctms/theme versions from Verdaccio — rollback
 * depends on being able to re-publish any past version.
 */
const catalogue = [light, dark, oceanCompact];

module.exports = catalogue;
