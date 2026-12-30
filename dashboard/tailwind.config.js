/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#090C12',
        surface: '#10151E',
        elevated: '#171E29',
        field: '#090D14',
        line: '#29313E',
        accent: '#6EE7B7',
        running: '#60A5FA',
        success: '#34D399',
        danger: '#FB7185',
        ink: '#E2E8F0',
        secondary: '#94A3B8',
        muted: '#78869B',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};