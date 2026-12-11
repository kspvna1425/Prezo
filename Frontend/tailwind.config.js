/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        display: ['"DM Serif Display"', 'Georgia', 'serif'],
      },
      colors: { brand: { 50: '#f3f0ff', 100: '#e9e3ff', 200: '#d6ccff', 300: '#b9a8fb', 400: '#9b87f5', 500: '#7c5cf0', 600: '#6a46e0', 700: '#5734c4', 800: '#432a96', 900: '#2e1d66' } },
      boxShadow: {
        glow: '0 10px 30px -10px rgba(106,70,224,.55)',
        soft: '0 1px 2px rgba(16,12,40,.04), 0 8px 24px -12px rgba(16,12,40,.12)',
      },
    },
  },
  plugins: [],
};
