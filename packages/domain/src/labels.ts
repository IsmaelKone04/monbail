import type { Commune, PropertyType } from './enums.js';
import type { SearchCriteria } from './schemas/search.js';

/**
 * Libellés français canoniques partagés par l'API (textes de notification) et le
 * web/mobile (affichage). Source unique pour éviter toute divergence de vocabulaire.
 */
export const COMMUNE_LABEL: Record<Commune, string> = {
  COCODY: 'Cocody',
  YOPOUGON: 'Yopougon',
  MARCORY: 'Marcory',
  KOUMASSI: 'Koumassi',
  TREICHVILLE: 'Treichville',
  ABOBO: 'Abobo',
  ADJAME: 'Adjamé',
  PLATEAU: 'Plateau',
  PORT_BOUET: 'Port-Bouët',
  ATTECOUBE: 'Attécoubé',
  BINGERVILLE: 'Bingerville',
  SONGON: 'Songon',
  ANYAMA: 'Anyama',
};

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  STUDIO: 'Studio',
  DEUX_PIECES: '2 pièces',
  TROIS_PIECES: '3 pièces',
  QUATRE_PIECES: '4 pièces',
  CINQ_PIECES_PLUS: '5 pièces ou plus',
  VILLA_BASSE: 'Villa basse',
  DUPLEX: 'Duplex',
  CHAMBRE_COLOCATION: 'Chambre en colocation',
};

/**
 * Résumé lisible d'un jeu de critères de recherche.
 * Ex. « 2 pièces à Cocody · Angré · ≥ 2 pièces · meublé · budget 120 000 FCFA ».
 */
export function resumeCriteresRecherche(criteres: SearchCriteria): string {
  const parts: string[] = [];
  if (criteres.type) parts.push(PROPERTY_TYPE_LABEL[criteres.type]);
  if (criteres.commune) parts.push(`à ${COMMUNE_LABEL[criteres.commune]}`);
  if (criteres.quartier) parts.push(criteres.quartier);
  if (criteres.nombrePiecesMin) parts.push(`≥ ${criteres.nombrePiecesMin} pièces`);
  if (criteres.surfaceMin) parts.push(`≥ ${criteres.surfaceMin} m²`);
  if (criteres.meuble) parts.push('meublé');
  if (criteres.budget) parts.push(`budget ${criteres.budget.toLocaleString('fr-FR')} FCFA`);
  return parts.length > 0 ? parts.join(' · ') : 'Toutes les annonces';
}
