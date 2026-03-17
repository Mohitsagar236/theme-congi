# CTMS Theme System

Runtime-switchable, **WCAG 2.2 AA**-compliant design-token system for micro-frontend web
applications. Themes change colours, typography, spacing, layout, and density in a single
atomic operation — **no page reload, no MFE redeployment**.

---

## Architecture overview

```
packages/theme/          @ctms/theme package  (theme data + validator + types)
  src/
    themes/              light.js · dark.js · ocean-compact.js
    catalogue.js         Ordered array of all ThemeDefinition objects
    validate.js          Public validator API (validateTheme / validateCatalogue)
    types.d.ts           Canonical TypeScript/JSDoc type declarations
  build/build.js         Compiles → dist/all-themes.js (IIFE CDN bundle)
  dist/                  Build output (git-ignored)

host-app/                Demo host application (browser ES modules)
  src/
    ThemeService.js      Single service: load → resolve → apply → propagate
    constants.js         Single source of truth for all magic strings
    logger.js            Structured, prod-aware logger
    main.js              Thin bootstrap orchestrator
  styles/base.css        All var() — WCAG 1.4.10 reflow at 320 px

example-mfe/             Demo micro-frontend embedded as an <iframe>
  index.html             postMessage receiver applies tokens to its own :root
  styles/mfe.css         Uses var() for every visual property

ci/
  wcag-lib.js            Pure WCAG helpers (no side effects — fully testable)
  wcag-check.js          CI gate: runs wcag-lib, exits 0/1, blocks publish on fail
  rollback.js            Rollback tool: moves dist-tags, rebuilds bundle
  __tests__/             Jest unit tests for wcag-lib
```

---

## Quick start

```bash
# 1. Install all dependencies (including jest, eslint, prettier)
npm install

# 2. Run the full CI pipeline locally (WCAG checks → tests → build)
npm run ci

# 3. Start Verdaccio (private npm registry)
npx verdaccio --config verdaccio/config.yaml

# 4. Publish the theme package to Verdaccio
npm publish --workspace=packages/theme

# 5. Open the host app in a browser
open host-app/index.html
```

---

## Scripts reference

| Script | Purpose |
|--------|---------|
| `npm run check` | WCAG 2.2 AA gate — exits 1 if any theme fails |
| `npm test` | Jest unit suite (116 tests) |
| `npm run test:coverage` | Test suite with coverage report |
| `npm run build` | Compile `dist/all-themes.js` CDN bundle |
| `npm run lint` | ESLint across all JS/CJS files |
| `npm run lint:fix` | ESLint with auto-fix |
| `npm run format` | Prettier format (write) |
| `npm run format:check` | Prettier format (check only, for CI) |
| `npm run ci` | Full pipeline: check → test → build |

---

## Adding a new theme

1. Create `packages/theme/src/themes/my-theme.js` modelled on `light.js`.
2. Validate it locally before opening a PR:
   ```js
   const { validateTheme } = require('@ctms/theme/src/validate');
   const result = validateTheme(require('./packages/theme/src/themes/my-theme'));
   if (!result.valid) console.error(result.errors);
   ```
3. Add it to `packages/theme/src/catalogue.js`.
4. Run `npm run check` — all 3 × N WCAG contrast pairs must pass.
5. Run `npm test` — new token completeness and WCAG tests are auto-generated.
6. Bump the patch version in `packages/theme/package.json`.

**Required tokens** (`packages/theme/src/types.d.ts` → `TokenSet`):

| Category | Tokens |
|----------|--------|
| Colour | `color-bg`, `color-surface`, `color-text`, `color-text-muted`, `color-primary`, `color-error`, `color-success`, `color-border`, `color-focus` |
| Typography | `font-family-base`, `font-size-base`, `line-height-base` |
| Spacing | `spacing-unit`, `card-padding`, `container-width` |
| Layout | `sidebar-width`, `header-height` |

---

## MFE contract (Section 12.1)

MFEs **must**:
- Use `var(--token-name)` for every colour, font, and spacing value in their CSS.
- Ship CSS rules for all four class combinations: `layout-sidebar`, `layout-top-nav`, `density-compact`, `density-comfortable`.
- Listen for `postMessage` with `type: 'ctms:theme-changed'` and apply the received `tokens`, `layout`, and `density` to their own `document.documentElement`.
- Accept only messages from the trusted host origin (not `'*'`).

MFEs **must not**:
- Load `all-themes.js` independently.
- Read or write `ctms:theme-preference` or `ctms:token-cache`.
- Hard-code any colour, font size, or spacing value.

---

## Rollback

```bash
# Roll back the stable CDN pointer to a previous @ctms/theme version
node ci/rollback.js 1.2.3
```

See `ci/rollback.js` for details. The script moves the `stable` dist-tag,
rebuilds the bundle, and prints the AWS S3 upload commands to run manually.

---

## Key design decisions

| Decision | Rationale |
|----------|-----------|
| CSS custom properties on `:root` | Cascade gives all child elements access without JS coupling |
| Full token payload via `postMessage` | CSS vars do not cross `<iframe>` boundaries |
| `postMessage` target is `window.location.origin` | Never `'*'` — prevents theme data leaking to hostile origins |
| `ctms:theme-preference` NOT cleared on logout | Theme preference is a UI preference, not session data |
| `ctms:token-cache` cleared on logout | Bundle cache may reflect a version the new user should not see |
| Stable CDN URL (60 s TTL) | Enables zero-downtime theme updates without redeploying any app |
| `ThemeService extends EventTarget` | Explicit, testable event contract; avoids polluting `window` |

---

## WCAG 2.2 AA compliance

Every colour pair in every theme is checked on every CI run:

| Pair | Threshold |
|------|-----------|
| `color-text` on `color-bg` / `color-surface` | 4.5 : 1 (normal text) |
| `color-text-muted` on `color-bg` / `color-surface` | 4.5 : 1 |
| `color-primary` on `color-bg` / `color-surface` | 4.5 : 1 |
| `color-error` on `color-bg` | 4.5 : 1 |
| `color-success` on `color-bg` | 4.5 : 1 |
| `color-focus` on `color-bg` / `color-surface` | 3.0 : 1 (UI component) |

Run `npm run check` to see all contrast ratios for all themes.
