'use strict';

// Light theme (Section 8.1)
module.exports = {
  themeName: 'light',
  meta: {
    label:       'Light',
    description: 'Default light theme — clean white background with high contrast',
  },
  tokens: {
    /* --- Colour --- */
    'color-bg':           '#F9FAFB',
    'color-surface':      '#FFFFFF',
    'color-text':         '#111827',
    'color-text-muted':   '#4B5563',
    'color-primary':      '#2563EB',
    'color-on-primary':   '#FFFFFF',
    'color-error':        '#B91C1C',
    'color-on-error':     '#FFFFFF',
    'color-success':      '#065F46',
    'color-on-success':   '#FFFFFF',
    'color-border':       '#D1D5DB',
    'color-focus':        '#2563EB',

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
  // Layout variant and density are CSS class names applied to <body>
  layout:  'layout-sidebar',
  density: 'density-comfortable',
};
