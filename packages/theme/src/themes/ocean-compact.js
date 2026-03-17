'use strict';

// Ocean Compact theme (Section 13.3)
module.exports = {
  themeName: 'ocean-compact',
  meta: {
    label:       'Ocean Compact',
    description: 'Blue palette with dense layout',
  },
  tokens: {
    /* --- Colour --- */
    'color-bg':           '#0C1A2E',
    'color-surface':      '#112240',
    'color-text':         '#E2E8F0',
    'color-text-muted':   '#94A3B8',
    'color-primary':      '#0EA5E9',
    'color-on-primary':   '#0C1A2E',
    'color-error':        '#F87171',
    'color-on-error':     '#0C1A2E',
    'color-success':      '#34D399',
    'color-on-success':   '#0C1A2E',
    'color-border':       '#1E3A5F',
    'color-focus':        '#0EA5E9',

    /* --- Typography --- */
    'font-family-base':   'Inter, system-ui, sans-serif',
    'font-family-mono':   'Menlo, Consolas, monospace',
    'font-size-base':     '14px',
    'line-height-base':   '1.4',

    /* --- Spacing --- */
    'spacing-unit':       '4px',
    'card-padding':       '12px',
    'container-width':    '1440px',

    /* --- Layout dimensions --- */
    'sidebar-width':      '200px',
    'header-height':      '48px',
  },
  layout:  'layout-top-nav',
  density: 'density-compact',
};
