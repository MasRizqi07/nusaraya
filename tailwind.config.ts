import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/context/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      colors: {
        nusa: {
          paper: 'var(--bg-primary)',
          subtle: 'var(--bg-subtle)',
          surface: 'var(--surface-card)',
          ink: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          border: 'var(--border-subtle)',
          50: '#e6f4ee',
          100: '#d1fae5',
          500: '#10b981',
          600: '#047857',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          rempah: '#b45309',
          alert: '#c2410c',
        },
      },
    },
  },
  plugins: [],
};

export default config;
