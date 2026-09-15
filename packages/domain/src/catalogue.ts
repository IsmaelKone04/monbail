import {
  COMMERCE_SURFACE_MAX,
  COMMERCE_SURFACE_MIN,
  SURFACE_MAX,
  SURFACE_MIN,
  TERRAIN_SURFACE_MAX,
  TERRAIN_SURFACE_MIN,
} from './constants.js';
import { PropertyCategory, TransactionType } from './enums.js';
import type { PropertyType } from './enums.js';

/**
 * Catalogue des biens couverts par monbail sur le marché ivoirien :
 * habitation (studios, appartements, villas, maisons, cours communes, chambres
 * en colocation), terrains / parcelles, et locaux commerciaux (magasins,
 * entrepôts). Chaque famille a ses propres règles de saisie et de conformité.
 */

/** Famille à laquelle appartient chaque type de bien. */
export const PROPERTY_TYPE_CATEGORY: Record<PropertyType, PropertyCategory> = {
  STUDIO: PropertyCategory.HABITATION,
  DEUX_PIECES: PropertyCategory.HABITATION,
  TROIS_PIECES: PropertyCategory.HABITATION,
  QUATRE_PIECES: PropertyCategory.HABITATION,
  CINQ_PIECES_PLUS: PropertyCategory.HABITATION,
  APPARTEMENT: PropertyCategory.HABITATION,
  VILLA_BASSE: PropertyCategory.HABITATION,
  DUPLEX: PropertyCategory.HABITATION,
  MAISON: PropertyCategory.HABITATION,
  COUR_COMMUNE: PropertyCategory.HABITATION,
  CHAMBRE_COLOCATION: PropertyCategory.HABITATION,
  TERRAIN_NU: PropertyCategory.TERRAIN,
  TERRAIN_AGRICOLE: PropertyCategory.TERRAIN,
  MAGASIN: PropertyCategory.COMMERCE,
  LOCAL_COMMERCIAL: PropertyCategory.COMMERCE,
  ENTREPOT: PropertyCategory.COMMERCE,
};

export function categorieDeType(type: PropertyType): PropertyCategory {
  return PROPERTY_TYPE_CATEGORY[type];
}

export function typesDeCategorie(categorie: PropertyCategory): PropertyType[] {
  return (Object.keys(PROPERTY_TYPE_CATEGORY) as PropertyType[]).filter(
    (t) => PROPERTY_TYPE_CATEGORY[t] === categorie,
  );
}

export interface RegleCatalogue {
  /** `nombrePieces` est-il obligatoire à la saisie ? */
  piecesRequises: boolean;
  /** Le champ « meublé » a-t-il un sens pour cette famille ? */
  meubleAutorise: boolean;
  /** Bornes de surface acceptées (m²). */
  surfaceMin: number;
  surfaceMax: number;
}

export const REGLE_CATALOGUE: Record<PropertyCategory, RegleCatalogue> = {
  HABITATION: {
    piecesRequises: true,
    meubleAutorise: true,
    surfaceMin: SURFACE_MIN,
    surfaceMax: SURFACE_MAX,
  },
  TERRAIN: {
    piecesRequises: false,
    meubleAutorise: false,
    surfaceMin: TERRAIN_SURFACE_MIN,
    surfaceMax: TERRAIN_SURFACE_MAX,
  },
  COMMERCE: {
    piecesRequises: false,
    meubleAutorise: false,
    surfaceMin: COMMERCE_SURFACE_MIN,
    surfaceMax: COMMERCE_SURFACE_MAX,
  },
};

export function regleDeType(type: PropertyType): RegleCatalogue {
  return REGLE_CATALOGUE[categorieDeType(type)];
}

/**
 * Le meublé ne concerne que la **location d'un logement** (longue ou courte
 * durée). On ne vend jamais une « maison meublée » sur monbail (la transaction
 * porte sur le bâti, pas le mobilier), et un terrain ou un magasin nu n'a pas de
 * meuble. La courte durée est **toujours** meublée.
 */
export function meubleApplicable(
  transactionType: TransactionType,
  type: PropertyType,
): boolean {
  return (
    (transactionType === TransactionType.LOCATION ||
      transactionType === TransactionType.COURTE_DUREE) &&
    regleDeType(type).meubleAutorise
  );
}

/**
 * La location meublée de courte durée ne concerne qu'un **logement** (habitation).
 * On ne loue pas un terrain ou un entrepôt « à la nuitée ».
 */
export function courteDureeApplicable(type: PropertyType): boolean {
  return categorieDeType(type) === PropertyCategory.HABITATION;
}

/**
 * La location-vente (bail avec option d'achat) ne concerne, comme la vente
 * classique dont elle partage l'issue, qu'un **logement** (habitation).
 */
export function locationVenteApplicable(type: PropertyType): boolean {
  return categorieDeType(type) === PropertyCategory.HABITATION;
}

/**
 * Les plafonds de la loi n°2019-576 (avance ≤ 2 mois, caution ≤ 2 mois) visent le
 * **bail à usage d'habitation**. Ils ne s'appliquent ni à la vente, ni au bail
 * commercial (magasin / local / entrepôt), où les montants sont libres mais
 * déclarés.
 *
 * La location-vente réutilise à l'identique les colonnes avance/caution d'un
 * bail classique pendant sa période d'option : par prudence, tant qu'aucune
 * qualification juridique définitive du « bail avec option d'achat » au sens
 * de cette loi n'a été tranchée avec un juriste, on lui applique les mêmes
 * plafonds — décision produit documentée dans docs/RAPPORT.md, pas une
 * certitude déduite du texte de loi.
 */
export function plafondsLegauxApplicables(
  transactionType: TransactionType,
  type: PropertyType,
): boolean {
  return (
    (transactionType === TransactionType.LOCATION ||
      transactionType === TransactionType.LOCATION_VENTE) &&
    categorieDeType(type) === PropertyCategory.HABITATION
  );
}
