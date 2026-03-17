'use strict';

// Dark theme (Section 8.1)
module.exports = {
  themeName: 'dark',
  meta: {
    label:       'Dark',
    description: 'Default dark theme — deep navy background with muted accents',
  },
  tokens: {
    /* --- Colour --- */
    'color-bg':           '#111827',
    'color-surface':      '#1F2937',
    'color-text':         '#F9FAFB',
    'color-text-muted':   '#9CA3AF',
    'color-primary':      '#60A5FA',
    'color-on-primary':   '#111827',
    'color-error':        '#FCA5A5',
    'color-on-error':     '#111827',
    'color-success':      '#6EE7B7',
    'color-on-success':   '#111827',
    'color-border':       '#374151',
    'color-focus':        '#60A5FA',

    /* --- Typography --- */
    'font-family-base':   'Inter, system-ui, sans-serif',
    'font-family-mono':   'Menlo, Consolas, monospace',
    'font-size-base':     '16px',
    'line-height-base':   '1.5',

    /* --- Spacing --- */
    'spacing-unit':       '8px',
    'card-padding':       '24px',
    'container-width':    '1280px',

    /* --- Layout dimensions --- */
    'sidebar-width':      '240px',
    'header-height':      '64px',
  },
  layout:  'layout-sidebar',
  density: 'density-comfortable',
};
