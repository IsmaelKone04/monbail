/**
 * Jetons visuels de l'app mobile — alignés sur la charte « Silent Luxury » du
 * site web (jetons `apps/web/src/app/globals.css`). Monochrome discret,
 * micro-bordures à ~7 %, ombres quasi invisibles, éclats de couleur ≤ 5 % :
 * vert sauge pour la validation, champagne pour le premium, terracotta pour les
 * alertes, ambre pour le Mobile Money.
 *
 * On reste volontairement sur un seul thème clair : le marché ivoirien est très
 * majoritairement sur des téléphones où le mode sombre système est peu utilisé,
 * et la charte elle-même est une palette « canvas » claire.
 */
import type { Tone } from './lib/labels';

export const colors = {
  // Surfaces
  bg: '#F9F9FB', // canvas
  canvas: '#F9F9FB',
  surface: '#FFFFFF',
  sunken: '#F1F5F9',
  // Filet : micro-bordure à ~7 %
  border: 'rgba(20, 22, 27, 0.08)',
  line: 'rgba(20, 22, 27, 0.07)',
  lineStrong: 'rgba(20, 22, 27, 0.12)',
  // Encre
  text: '#14161B',
  ink: '#14161B',
  inkStrong: '#0A0A0A',
  textSoft: '#64748B', // muted
  muted: '#64748B',
  textFaint: '#94A3B8', // faint
  faint: '#94A3B8',
  onDark: '#FFFFFF',
  // Éclats
  brand: '#15803D', // vert sauge — validation / séquestre sécurisé
  brandDark: '#166534',
  brandSoft: '#ECF3EE', // brand-wash
  premium: '#A98B5D', // champagne
  premiumSoft: '#F5F0E7',
  danger: '#991B1B', // terracotta — litige / alerte critique
  dangerSoft: '#FBECEA',
  success: '#15803D',
  successSoft: '#ECF3EE',
  warning: '#B7791F', // ambre — Mobile Money / attention
  warningSoft: '#FAF2E4',
  money: '#B7791F',
  info: '#1E5FA8',
  infoSoft: '#E9F1FB',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  pill: 999,
} as const;

/**
 * Familles Inter chargées dans `app/_layout.tsx`. Les polices Google nommées ne
 * réagissent pas à `fontWeight` : on référence donc explicitement la graisse.
 * En cas d'échec de chargement, ces noms retombent proprement sur la police
 * système.
 */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const font = {
  h1: 26,
  h2: 20,
  h3: 16,
  body: 15,
  small: 13,
  tiny: 11,
} as const;

/** Interlignage confortable, dans l'esprit « respiration » de la charte. */
export const lineHeight = {
  h1: 32,
  h2: 26,
  body: 22,
  small: 19,
} as const;

/** Courbe « ease-out » de la charte (`cubic-bezier(0.16, 1, 0.3, 1)`). */
export const easing = { x1: 0.16, y1: 1, x2: 0.3, y2: 1 } as const;

/** Ombre « quasi invisible » commune aux cartes. */
export const cardShadow = {
  shadowColor: '#14161B',
  shadowOpacity: 0.04,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 1,
} as const;

export interface TonePalette {
  bg: string;
  fg: string;
}

export const TONE_PALETTE: Record<Tone, TonePalette> = {
  neutral: { bg: '#EEF1F4', fg: colors.textSoft },
  brand: { bg: colors.brandSoft, fg: colors.brandDark },
  success: { bg: colors.successSoft, fg: colors.brandDark },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
};
