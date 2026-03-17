'use strict';

const catalogue                      = require('./catalogue');
const { validateTheme, validateCatalogue } = require('./validate');

/**
 * Returns every theme in the catalogue.
 * @returns {Array<Object>}
 */
function getAll() {
  return catalogue;
}

/**
 * Returns a single theme by name, or null if not found.
 * @param {string} name  e.g. 'dark', 'ocean-compact'
 * @returns {Object|null}
 */
function getTheme(name) {
  return catalogue.find((t) => t.themeName === name) ?? null;
}

/**
 * Returns the names of every theme in the catalogue.
 * @returns {string[]}
 */
function getThemeNames() {
  return catalogue.map((t) => t.themeName);
}

module.exports = { catalogue, getAll, getTheme, getThemeNames, validateTheme, validateCatalogue };
