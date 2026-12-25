/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Vazirmatn', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        obsidian: {
          950: '#050811',
          900: '#090e1a',
          850: '#0d1424',
          800: '#121c31',
          700: '#1b2944',
        },
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(34, 211, 238, 0.35)',
        'glow-indigo': '0 0 36px -8px rgba(99, 102, 241, 0.4)',
        'glow-emerald': '0 0 20px -4px rgba(16, 185, 129, 0.45)',
      },
    },
  },
  plugins: [],
};
