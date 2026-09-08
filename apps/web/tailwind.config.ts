import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

/** Passe une variable CSS `R G B` en couleur Tailwind avec support d'opacité. */
const rgb = (v: string) => `rgb(var(${v}) / <alpha-value>)`;

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: rgb('--canvas'),
        surface: rgb('--surface'),
        sunken: rgb('--sunken'),
        ink: {
          DEFAULT: rgb('--ink'),
          strong: rgb('--ink-strong'),
        },
        muted: rgb('--muted'),
        faint: rgb('--faint'),
        // Accent principal — conservé sous le nom `brand` pour la compatibilité
        // avec les pages non encore migrées ; valeur = vert sauge « Silent Luxury ».
        brand: {
          DEFAULT: rgb('--brand'),
          dark: rgb('--brand-strong'),
          light: rgb('--brand-wash'),
        },
        premium: {
          DEFAULT: rgb('--premium'),
          wash: rgb('--premium-wash'),
        },
        critical: {
          DEFAULT: rgb('--critical'),
          wash: rgb('--critical-wash'),
        },
        accent: rgb('--money'),
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xs: 'var(--radius-xs)',
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius)',
        md: 'var(--radius)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        '2xl': 'var(--radius-xl)',
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        sm: 'var(--shadow-sm)',
        DEFAULT: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        glass: 'var(--shadow-glass)',
        none: 'none',
      },
      transitionTimingFunction: {
        out: 'var(--ease-out)',
        'in-out': 'var(--ease-in-out)',
        spring: 'var(--ease-spring)',
      },
      transitionDuration: {
        fast: 'var(--dur-fast)',
        DEFAULT: 'var(--dur)',
        slow: 'var(--dur-slow)',
      },
      keyframes: {
        'fade-slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.97)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'slide-in-right': {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        'slide-out-right': {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(100%)' },
        },
        'slide-in-left': {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(0)' },
        },
        'slide-out-left': {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-100%)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'fade-slide-up': 'fade-slide-up var(--dur) var(--ease-out) both',
        'fade-in': 'fade-in var(--dur) var(--ease-out) both',
        'scale-in': 'scale-in var(--dur-fast) var(--ease-out) both',
        'slide-in-right': 'slide-in-right var(--dur-slow) var(--ease-out) both',
        'slide-out-right': 'slide-out-right var(--dur) var(--ease-in-out) both',
        'slide-in-left': 'slide-in-left var(--dur-slow) var(--ease-out) both',
        'slide-out-left': 'slide-out-left var(--dur) var(--ease-in-out) both',
        'accordion-down': 'accordion-down var(--dur) var(--ease-out)',
        'accordion-up': 'accordion-up var(--dur) var(--ease-out)',
      },
    },
  },
  plugins: [animate],
};

export default config;
