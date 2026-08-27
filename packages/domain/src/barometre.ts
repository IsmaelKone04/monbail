/**
 * Baromètre du marché : statistiques agrégées de loyer (LOCATION) et de prix de
 * vente (VENTE) au mètre carré, par commune et par type de bien. Les agrégats ne
 * sont exposés qu'au-delà d'un échantillon minimal (anti-déanonymisation et
 * anti-bruit statistique).
 */

/** Médiane d'une série de nombres. Renvoie 0 pour une série vide. */
export function mediane(valeurs: number[]): number {
  if (valeurs.length === 0) return 0;
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 === 0
    ? (tri[milieu - 1]! + tri[milieu]!) / 2
    : tri[milieu]!;
}

/** Moyenne d'une série de nombres. Renvoie 0 pour une série vide. */
export function moyenne(valeurs: number[]): number {
  if (valeurs.length === 0) return 0;
  return valeurs.reduce((s, v) => s + v, 0) / valeurs.length;
}

export interface EchantillonMarche {
  prixM2: number;
  montant: number;
}

export interface AgregatMarche {
  echantillon: number;
  prixM2Median: number;
  prixM2Moyen: number;
  montantMedian: number;
  montantMin: number;
  montantMax: number;
}

/**
 * Agrège une liste d'échantillons de marché en indicateurs prêts à afficher.
 * Renvoie `null` si l'échantillon est sous le seuil.
 */
export function agregerMarche(
  echantillons: EchantillonMarche[],
  seuil: number,
): AgregatMarche | null {
  if (echantillons.length < seuil) return null;
  const prixM2 = echantillons.map((e) => e.prixM2);
  const montants = echantillons.map((e) => e.montant);
  return {
    echantillon: echantillons.length,
    prixM2Median: Math.round(mediane(prixM2) * 100) / 100,
    prixM2Moyen: Math.round(moyenne(prixM2) * 100) / 100,
    montantMedian: Math.round(mediane(montants)),
    montantMin: Math.min(...montants),
    montantMax: Math.max(...montants),
  };
}
