/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Segoe UI Variable', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        obsidian: {
          950: '#050810',
          900: '#080d18',
          850: '#0c1323',
          800: '#111a2e',
          700: '#1c2942',
        },
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(56, 189, 248, 0.35)',
        'glow-indigo': '0 0 36px -8px rgba(99, 102, 241, 0.42)',
        'glow-emerald': '0 0 24px -4px rgba(16, 185, 129, 0.45)',
      },
    },
  },
  plugins: [],
};
