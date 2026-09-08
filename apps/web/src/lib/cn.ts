import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Concatène des classes conditionnelles puis résout les conflits Tailwind
 * (la dernière classe utilitaire d'une même famille gagne).
 */
export function cn(...parts: ClassValue[]): string {
  return twMerge(clsx(parts));
}
