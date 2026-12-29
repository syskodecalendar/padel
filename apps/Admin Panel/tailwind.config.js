/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50:  '#f0f4f8',
          100: '#d9e2ec',
          200: '#bcccdc',
          300: '#9fb3c8',
          400: '#829ab1',
          500: '#627d98',
          600: '#486581',
          700: '#334e68',
          800: '#243b53',
          900: '#102a43',
          950: '#0a1929',
        },
        gold: {
          50:  '#fffdf0',
          100: '#fef9c3',
          200: '#fef08a',
          300: '#fde047',
          400: '#facc15',
          500: '#eab308',
          600: '#ca8a04',
          700: '#a16207',
          800: '#854d0e',
          900: '#713f12',
        },
        /** DESIGN.md primary palette */
        primary: {
          DEFAULT:   '#000000',
          container: '#131b2e',
          on:        '#ffffff',
          'on-container': '#7c839b',
        },
        /** DESIGN.md surface palette */
        surface: {
          DEFAULT:   '#f8f9ff',
          dim:       '#cbdbf5',
          low:       '#eff4ff',
          container: '#e5eeff',
          high:      '#dce9ff',
          highest:   '#d3e4fe',
        },
        /** Booking modal design tokens */
        'outline-variant': '#e2e8f0',
        'outline-muted':   '#d3c5ac',
      },
      fontFamily: {
        sans:    ['Inter', 'system-ui', 'sans-serif'],
        display: ['Sora', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        /** Level 1 – Cards: ambient, Navy-tinted */
        card:       '0 1px 4px rgba(16, 42, 67, 0.06), 0 1px 2px rgba(16, 42, 67, 0.04)',
        'card-hover':'0 4px 16px rgba(16, 42, 67, 0.12), 0 2px 6px rgba(16, 42, 67, 0.06)',
        /** Level 2 – Dropdowns / Modals */
        modal:      '0 12px 40px rgba(16, 42, 67, 0.18), 0 4px 12px rgba(16, 42, 67, 0.10)',
      },
      spacing: {
        sidebar: '280px',
        header:  '72px',
      },
    },
  },
  plugins: [],
};
