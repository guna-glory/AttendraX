/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        app:           'hsl(var(--app)          / <alpha-value>)',
        surface:       'hsl(var(--surface)       / <alpha-value>)',
        surface2:      'hsl(var(--surface2)      / <alpha-value>)',
        border:        'hsl(var(--border)        / <alpha-value>)',
        fg:            'hsl(var(--fg)            / <alpha-value>)',
        muted:         'hsl(var(--muted)         / <alpha-value>)',
        primary:       'hsl(var(--primary)       / <alpha-value>)',
        primaryFg:     'hsl(var(--primaryFg)     / <alpha-value>)',
        primaryHover:  'hsl(var(--primaryHover)  / <alpha-value>)',
        sidebar:       'hsl(var(--sidebar)       / <alpha-value>)',
        sidebarBorder: 'hsl(var(--sidebarBorder) / <alpha-value>)',
        sidebarFg:     'hsl(var(--sidebarFg)     / <alpha-value>)',
        sidebarMuted:  'hsl(var(--sidebarMuted)  / <alpha-value>)',
        ring:          'hsl(var(--ring)          / <alpha-value>)',
      },
      boxShadow: {
        card: '0 1px 3px hsl(var(--shadow) / 0.15), 0 1px 2px hsl(var(--shadow) / 0.10)',
        'card-lg': '0 4px 16px hsl(var(--shadow) / 0.14), 0 1px 4px hsl(var(--shadow) / 0.08)',
        sidebar: '2px 0 12px hsl(var(--shadow) / 0.08)',
      },
    },
  },
  plugins: [],
}
