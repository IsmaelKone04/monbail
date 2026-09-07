/**
 * Jetons visuels de l'app mobile — alignés sur la charte du site web (vert
 * monbail `#0f7b5f`, fonds crème, texte ardoise). On reste volontairement sur un
 * seul thème clair pour le MVP : le marché ivoirien est très majoritairement sur
 * des téléphones où le mode sombre système est peu utilisé, et un thème unique
 * évite une classe entière de bugs de contraste à ce stade.
 */
import type { Tone } from './lib/labels';

export const colors = {
  brand: '#0f7b5f',
  brandDark: '#0b5c47',
  brandSoft: '#e6f2ee',
  bg: '#faf9f6',
  surface: '#ffffff',
  border: '#e4e2db',
  text: '#1f2733',
  textSoft: '#5b6472',
  textFaint: '#8b93a1',
  danger: '#b3261e',
  dangerSoft: '#fbeae9',
  success: '#1b7f4b',
  successSoft: '#e7f4ec',
  warning: '#9a6700',
  warningSoft: '#fdf3e2',
  info: '#1f5fa8',
  infoSoft: '#e8f0fb',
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
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const font = {
  h1: 24,
  h2: 19,
  h3: 16,
  body: 15,
  small: 13,
  tiny: 11,
} as const;

export interface TonePalette {
  bg: string;
  fg: string;
}

export const TONE_PALETTE: Record<Tone, TonePalette> = {
  neutral: { bg: '#eef0f2', fg: colors.textSoft },
  brand: { bg: colors.brandSoft, fg: colors.brand },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
};
