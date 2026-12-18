/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          DEFAULT: '#0EA5E9',
          700: '#38BDF8',
          600: '#0284C7',
          100: 'rgba(148, 163, 184, 0.16)',
          50: 'rgba(56, 189, 248, 0.12)',
        },
        paper: {
          DEFAULT: '#070E24',
          card: '#0E1938',
        },
        text: {
          DEFAULT: '#F8FAFC',
          soft: '#94A3B8',
        },
        saffron: {
          DEFAULT: '#38BDF8',
          100: 'rgba(56, 189, 248, 0.15)',
        },
        ok: {
          DEFAULT: '#34D399',
          100: 'rgba(52, 211, 153, 0.15)',
        },
        bad: {
          DEFAULT: '#FB7185',
          100: 'rgba(251, 113, 133, 0.15)',
        },
      },
    },
  },
  plugins: [],
};
