/**
 * Prix suggéré (baromètre v2) — suggestion **déterministe** de loyer (LOCATION) ou
 * de prix de vente (VENTE) au moment du dépôt d'une annonce, calculée à partir des
 * agrégats du baromètre (`BarometreAgregat`) ou, quand l'échantillon le permet, des
 * points de marché du quartier exact.
 *
 * Aucun apprentissage automatique : la suggestion est une médiane pondérée du prix
 * au m² observé, multipliée par la surface, arrondie à un montant présentable. Elle
 * préfigure le « Dynamic Pricing Engine » du § 18 du cahier des charges, qui
 * remplacera cette heuristique par un modèle une fois le volume suffisant.
 */

import type { PropertyCategory, PropertyType, TransactionType } from './enums.js';

/** D'où vient la suggestion, du plus précis au plus large. */
export type BaseSuggestion =
  | 'QUARTIER_TYPE'
  | 'COMMUNE_TYPE'
  | 'COMMUNE_CATEGORIE'
  | 'COMMUNE';

/** Fiabilité de la suggestion, dérivée de la base et de la taille d'échantillon. */
export type ConfianceSuggestion = 'ELEVEE' | 'MOYENNE' | 'FAIBLE';

/** Positionnement d'un montant saisi par rapport à la suggestion. */
export type VerdictPrix = 'SOUS_MARCHE' | 'COHERENT' | 'AU_DESSUS' | 'TRES_AU_DESSUS';

/**
 * Cellule d'agrégat consommée par le calcul : une ligne `BarometreAgregat` ou une
 * synthèse de quartier reconstruite à partir de `MarketSample`.
 */
export interface CelluleMarche {
  category: PropertyCategory | string;
  propertyType: PropertyType | string;
  echantillon: number;
  prixM2Median: number;
}

export interface EntreeSuggestion {
  transactionType: TransactionType | 'LOCATION' | 'VENTE';
  propertyType: PropertyType | string;
  category: PropertyCategory | string;
  surfaceM2: number;
}

export interface SuggestionPrix {
  transactionType: TransactionType | 'LOCATION' | 'VENTE';
  surfaceM2: number;
  /** Prix médian au m² retenu (FCFA). */
  prixM2Median: number;
  /** Montant conseillé, arrondi à un palier commercial (FCFA). */
  montantSuggere: number;
  /** Bas de fourchette raisonnable (FCFA). */
  fourchetteBasse: number;
  /** Haut de fourchette raisonnable (FCFA). */
  fourchetteHaute: number;
  base: BaseSuggestion;
  /** Nombre de points de marché derrière la suggestion. */
  echantillon: number;
  confiance: ConfianceSuggestion;
}

export interface PositionPrix {
  /** Écart du montant saisi vs `montantSuggere`, en pourcentage arrondi. */
  ecartPct: number;
  verdict: VerdictPrix;
}

/** Amplitude de la fourchette autour du point médian (± 15 %). */
export const SUGGESTION_FOURCHETTE_RATIO = 0.15;

export const BASE_SUGGESTION_LABEL: Record<BaseSuggestion, string> = {
  QUARTIER_TYPE: 'annonces comparables de ce quartier',
  COMMUNE_TYPE: 'annonces du même type dans la commune',
  COMMUNE_CATEGORIE: 'annonces de la même catégorie dans la commune',
  COMMUNE: 'ensemble des annonces de la commune',
};

export const CONFIANCE_SUGGESTION_LABEL: Record<ConfianceSuggestion, string> = {
  ELEVEE: 'Estimation fiable',
  MOYENNE: 'Estimation indicative',
  FAIBLE: 'Estimation approximative',
};

export const VERDICT_PRIX_LABEL: Record<VerdictPrix, string> = {
  SOUS_MARCHE: 'sous le marché',
  COHERENT: 'cohérent avec le marché',
  AU_DESSUS: 'au-dessus du marché',
  TRES_AU_DESSUS: 'très au-dessus du marché',
};

/**
 * Médiane pondérée par l'échantillon : chaque cellule pèse `echantillon` points.
 * Renvoie 0 pour une entrée vide. Déterministe (tri stable sur la valeur).
 */
export function medianePonderee(cellules: CelluleMarche[]): number {
  const valides = cellules.filter((c) => c.echantillon > 0 && c.prixM2Median > 0);
  if (valides.length === 0) return 0;
  if (valides.length === 1) return valides[0]!.prixM2Median;

  const tri = [...valides].sort((a, b) => a.prixM2Median - b.prixM2Median);
  const total = tri.reduce((s, c) => s + c.echantillon, 0);
  const cible = total / 2;
  let cumul = 0;
  for (const c of tri) {
    cumul += c.echantillon;
    if (cumul >= cible) return c.prixM2Median;
  }
  return tri[tri.length - 1]!.prixM2Median;
}

/**
 * Arrondi commercial : ramène un montant à un palier lisible, d'autant plus large
 * que le montant est élevé. Déterministe et monotone.
 */
export function arrondiCommercial(montant: number): number {
  if (!Number.isFinite(montant) || montant <= 0) return 0;
  const palier =
    montant < 100_000
      ? 5_000
      : montant < 1_000_000
        ? 25_000
        : montant < 10_000_000
          ? 100_000
          : montant < 100_000_000
            ? 1_000_000
            : 5_000_000;
  return Math.max(palier, Math.round(montant / palier) * palier);
}

function confiancePour(base: BaseSuggestion, echantillon: number): ConfianceSuggestion {
  if (base === 'COMMUNE') return 'FAIBLE';
  if (base === 'COMMUNE_CATEGORIE') return echantillon >= 20 ? 'MOYENNE' : 'FAIBLE';
  // QUARTIER_TYPE ou COMMUNE_TYPE
  if (echantillon >= 20) return 'ELEVEE';
  if (echantillon >= 8) return 'MOYENNE';
  return 'FAIBLE';
}

/**
 * Construit la suggestion à partir des cellules d'une commune (toutes catégories
 * et types confondus). Choisit la base la plus précise disponible :
 *   1. (commune, catégorie, type)  → COMMUNE_TYPE
 *   2. (commune, catégorie)        → COMMUNE_CATEGORIE
 *   3. (commune)                   → COMMUNE
 * Renvoie `null` si aucune cellule n'est exploitable.
 *
 * Une cellule de quartier déjà résolue en amont peut être passée via `quartier`
 * (base QUARTIER_TYPE, prioritaire sur tout le reste).
 */
export function construireSuggestion(
  entree: EntreeSuggestion,
  cellulesCommune: CelluleMarche[],
  quartier?: CelluleMarche | null,
): SuggestionPrix | null {
  if (entree.surfaceM2 <= 0) return null;

  let base: BaseSuggestion;
  let retenues: CelluleMarche[];

  if (quartier && quartier.echantillon > 0 && quartier.prixM2Median > 0) {
    base = 'QUARTIER_TYPE';
    retenues = [quartier];
  } else {
    const parType = cellulesCommune.filter(
      (c) => c.category === entree.category && c.propertyType === entree.propertyType,
    );
    const parCategorie = cellulesCommune.filter((c) => c.category === entree.category);
    if (parType.length > 0) {
      base = 'COMMUNE_TYPE';
      retenues = parType;
    } else if (parCategorie.length > 0) {
      base = 'COMMUNE_CATEGORIE';
      retenues = parCategorie;
    } else if (cellulesCommune.length > 0) {
      base = 'COMMUNE';
      retenues = cellulesCommune;
    } else {
      return null;
    }
  }

  const prixM2Median = medianePonderee(retenues);
  if (prixM2Median <= 0) return null;

  const echantillon = retenues.reduce((s, c) => s + c.echantillon, 0);
  const point = arrondiCommercial(prixM2Median * entree.surfaceM2);
  if (point <= 0) return null;

  return {
    transactionType: entree.transactionType,
    surfaceM2: entree.surfaceM2,
    prixM2Median: Math.round(prixM2Median * 100) / 100,
    montantSuggere: point,
    fourchetteBasse: arrondiCommercial(point * (1 - SUGGESTION_FOURCHETTE_RATIO)),
    fourchetteHaute: arrondiCommercial(point * (1 + SUGGESTION_FOURCHETTE_RATIO)),
    base,
    echantillon,
    confiance: confiancePour(base, echantillon),
  };
}

/**
 * Positionne un montant saisi par le bailleur par rapport à la suggestion.
 * Le verdict s'appuie sur la fourchette, pas sur un seuil arbitraire :
 *   - sous la fourchette basse            → SOUS_MARCHE
 *   - dans la fourchette                  → COHERENT
 *   - jusqu'à +25 % au-dessus du haut     → AU_DESSUS
 *   - au-delà                             → TRES_AU_DESSUS
 */
export function positionnerPrix(
  montantSaisi: number,
  suggestion: SuggestionPrix,
): PositionPrix {
  const ref = suggestion.montantSuggere;
  const ecartPct = ref > 0 ? Math.round(((montantSaisi - ref) / ref) * 100) : 0;

  let verdict: VerdictPrix;
  if (montantSaisi < suggestion.fourchetteBasse) verdict = 'SOUS_MARCHE';
  else if (montantSaisi <= suggestion.fourchetteHaute) verdict = 'COHERENT';
  else if (montantSaisi <= suggestion.fourchetteHaute * 1.25) verdict = 'AU_DESSUS';
  else verdict = 'TRES_AU_DESSUS';

  return { ecartPct, verdict };
}
