import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Palette monbail — vert confiance / orange Mobile Money.
        brand: {
          DEFAULT: '#0f7b5f',
          dark: '#0a5c46',
          light: '#e6f4ef',
        },
        accent: '#f28c28',
      },
    },
  },
  plugins: [],
};

export default config;
