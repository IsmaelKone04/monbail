import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Hauteur de la barre d'onglets translucide (hors marge de sécurité basse). La
 * barre est en `position: absolute` pour que le contenu défile derrière le
 * flou `expo-blur` ; les écrans d'onglet ajoutent donc cette réserve en bas de
 * leur liste défilante.
 */
export const TAB_BAR_BASE_HEIGHT = 52;

export function useTabBarInset(): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_BASE_HEIGHT + insets.bottom;
}
