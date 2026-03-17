/**
 * @file logger.js
 * Structured, environment-aware logger for the CTMS host application.
 *
 * Design decisions:
 *   - `debug` and `info` are no-ops in production to keep DevTools clean.
 *   - `warn` and `error` always surface — they carry operational significance.
 *   - All methods accept an optional `meta` object for structured context.
 *   - The prefix `[ctms]` makes log lines easy to filter in crowded DevTools.
 *   - The logger is a frozen object — consumers cannot accidentally monkey-patch it.
 *
 * In a production deployment wired to a real observability platform
 * (e.g. Datadog, OpenTelemetry), replace the console calls with the
 * platform's browser SDK. The call-sites in ThemeService / main.js stay unchanged.
 *
 * Usage:
 *   import { logger } from './logger.js';
 *   logger.info('Theme applied', { themeName: 'dark', durationMs: 4 });
 *   logger.error('Bundle unavailable', { url: CDN_STABLE_URL, status: 503 });
 */

const PREFIX = '[ctms]';

/** True when running at the production origin (not localhost / 127.0.0.1). */
const IS_PRODUCTION = (() => {
  try {
    const { hostname } = window.location;
    return hostname !== 'localhost' && hostname !== '127.0.0.1' && !hostname.startsWith('192.168.');
  } catch {
    return false;
  }
})();

/**
 * Formats a log line with ISO timestamp, level badge, message, and optional
 * serialised metadata.
 *
 * @param {'DEBUG'|'INFO'|'WARN'|'ERROR'} level
 * @param {string} message
 * @param {object|undefined} meta
 * @returns {string}
 */
function formatMessage(level, message, meta) {
  const ts = new Date().toISOString();
  const base = `${PREFIX} ${ts} [${level}] ${message}`;
  return meta ? `${base} ${JSON.stringify(meta)}` : base;
}

/**
 * Structured logger.
 *
 * @type {{
 *   debug(message: string, meta?: object): void;
 *   info(message: string, meta?: object): void;
 *   warn(message: string, meta?: object): void;
 *   error(message: string, meta?: object): void;
 * }}
 */
export const logger = Object.freeze({
  /**
   * Low-level diagnostic messages. No-op in production.
   * @param {string} message
   * @param {object} [meta]
   */
  debug(message, meta) {
    if (IS_PRODUCTION) return;
    console.debug(formatMessage('DEBUG', message, meta));
  },

  /**
   * Informational messages about normal lifecycle events. No-op in production.
   * @param {string} message
   * @param {object} [meta]
   */
  info(message, meta) {
    if (IS_PRODUCTION) return;
    console.info(formatMessage('INFO', message, meta));
  },

  /**
   * Non-fatal conditions that warrant attention (e.g. CDN fallback used).
   * Always surfaces — even in production.
   * @param {string} message
   * @param {object} [meta]
   */
  warn(message, meta) {
    console.warn(formatMessage('WARN', message, meta));
  },

  /**
   * Failures that affect functionality.
   * Always surfaces — even in production.
   * @param {string} message
   * @param {object} [meta]
   */
  error(message, meta) {
    console.error(formatMessage('ERROR', message, meta));
  },
});
