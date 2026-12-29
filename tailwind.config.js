/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          DEFAULT: '#F9F2F7',
          card: '#FFFFFF',
          muted: '#F2E6EE',
          border: '#E4CFE0',
        },
        forest: {
          DEFAULT: '#1A1719',
          dark: '#0E0C0D',
          light: '#F3E8F0',
          mid: '#3A3137',
        },
        amberx: {
          DEFAULT: '#C89EC0',
          dark: '#9B6A8E',
          light: '#F5EBF2',
        },
        blush: {
          canvas: '#FCF7FA',
          soft: '#F6EBF3',
          line: '#DEC2D7',
          lilac: '#C89EC0',
          mauve: '#9B6A8E',
          'mauve-dark': '#7F5274',
          ink: '#1A1719',
          body: '#4F464C',
        },
        staff: {
          bg: '#F9F2F7',
          header: '#FFFFFF',
          card: '#FFFFFF',
          border: '#E4CFE0',
        },
        luxe: {
          bg: '#FCF7FA',
          deep: '#F5EAF2',
          surface: '#FFFFFF',
          card: '#FFFFFF',
          slate: '#F3E8F0',
          border: '#E4CFE0',
          gold: '#9B6A8E',
          'gold-dark': '#7F5274',
          ivory: '#1A1719',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        display: ['"Playfair Display"', '"Barlow Condensed"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 28px rgba(155, 106, 142, 0.10)',
        bar: '0 -4px 24px rgba(26, 23, 25, 0.12)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
