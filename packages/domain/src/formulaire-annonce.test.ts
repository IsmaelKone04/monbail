import { describe, expect, it } from 'vitest';
import { PropertyCategory, PropertyType, TransactionType } from './enums.js';
import {
  NATURES_DE_BIEN,
  champAnnonceActif,
  natureBienAutorisee,
  plandeSaisieAnnonce,
} from './formulaire-annonce.js';

describe('NATURES_DE_BIEN', () => {
  it('propose la courte durée uniquement pour un logement', () => {
    const courtes = NATURES_DE_BIEN.filter(
      (n) => n.transactionType === TransactionType.COURTE_DUREE,
    );
    expect(courtes).toHaveLength(1);
    expect(courtes[0]!.categorie).toBe(PropertyCategory.HABITATION);
  });

  it('n’a que des types par défaut cohérents avec leur catégorie', () => {
    for (const n of NATURES_DE_BIEN) {
      expect(natureBienAutorisee(n.transactionType, n.categorie)).toBe(true);
    }
  });
});

describe('natureBienAutorisee', () => {
  it('refuse la courte durée pour un terrain ou un commerce', () => {
    expect(natureBienAutorisee(TransactionType.COURTE_DUREE, PropertyCategory.TERRAIN)).toBe(false);
    expect(natureBienAutorisee(TransactionType.COURTE_DUREE, PropertyCategory.COMMERCE)).toBe(false);
  });
});

describe('plandeSaisieAnnonce — location habitation', () => {
  const plan = plandeSaisieAnnonce(TransactionType.LOCATION, PropertyType.STUDIO);
  it('a 6 étapes dont la nature en premier et les photos en dernier', () => {
    expect(plan.etapes.map((e) => e.cle)).toEqual([
      'nature',
      'bien',
      'localisation',
      'conditions',
      'rattachement',
      'photos',
    ]);
  });
  it('exige les pièces, autorise le meublé, applique les plafonds', () => {
    expect(plan.piecesRequises).toBe(true);
    expect(plan.meubleAutorise).toBe(true);
    expect(plan.meubleForce).toBe(false);
    expect(plan.plafondsLegaux).toBe(true);
    expect(plan.referenceFonciereObligatoire).toBe(false);
  });
  it('l’étape conditions porte sur les finances de location', () => {
    const conditions = plan.etapes.find((e) => e.cle === 'conditions');
    expect(conditions?.sections).toEqual(['financesLocation']);
  });
});

describe('plandeSaisieAnnonce — courte durée', () => {
  const plan = plandeSaisieAnnonce(TransactionType.COURTE_DUREE, PropertyType.STUDIO);
  it('impose le meublé et cible le bloc séjour', () => {
    expect(plan.meubleForce).toBe(true);
    expect(plan.meubleAutorise).toBe(true);
    expect(plan.plafondsLegaux).toBe(false);
    expect(plan.etapes.find((e) => e.cle === 'conditions')?.sections).toEqual(['sejourCourteDuree']);
  });
});

describe('plandeSaisieAnnonce — vente terrain', () => {
  const plan = plandeSaisieAnnonce(TransactionType.VENTE, PropertyType.TERRAIN_NU);
  it('n’exige pas les pièces, interdit le meublé, exige la référence foncière', () => {
    expect(plan.piecesRequises).toBe(false);
    expect(plan.meubleAutorise).toBe(false);
    expect(plan.referenceFonciereObligatoire).toBe(true);
    expect(plan.surfaceLabel).toBe('du terrain');
    expect(plan.etapes.find((e) => e.cle === 'conditions')?.sections).toEqual(['financesVente']);
  });
});

describe('plandeSaisieAnnonce — location-vente', () => {
  const plan = plandeSaisieAnnonce(TransactionType.LOCATION_VENTE, PropertyType.MAISON);
  it('exige les pièces, interdit le meublé, applique les plafonds et la référence foncière', () => {
    expect(plan.piecesRequises).toBe(true);
    expect(plan.meubleAutorise).toBe(false);
    expect(plan.meubleForce).toBe(false);
    expect(plan.plafondsLegaux).toBe(true);
    expect(plan.referenceFonciereObligatoire).toBe(true);
  });
  it('l’étape conditions porte sur financesLocationVente', () => {
    const conditions = plan.etapes.find((e) => e.cle === 'conditions');
    expect(conditions?.sections).toEqual(['financesLocationVente']);
  });
});

describe('plandeSaisieAnnonce — bail commercial', () => {
  const plan = plandeSaisieAnnonce(TransactionType.LOCATION, PropertyType.MAGASIN);
  it('n’applique pas les plafonds loi 2019-576', () => {
    expect(plan.plafondsLegaux).toBe(false);
    expect(plan.piecesRequises).toBe(false);
    expect(plan.surfaceLabel).toBe('au sol');
  });
});

describe('champAnnonceActif', () => {
  it('active loyer/avance/caution pour la location et la location-vente', () => {
    expect(champAnnonceActif('loyerMensuel', TransactionType.LOCATION, PropertyType.STUDIO)).toBe(true);
    expect(champAnnonceActif('loyerMensuel', TransactionType.LOCATION_VENTE, PropertyType.MAISON)).toBe(true);
    expect(champAnnonceActif('loyerMensuel', TransactionType.VENTE, PropertyType.MAISON)).toBe(false);
    expect(champAnnonceActif('cautionDemandee', TransactionType.COURTE_DUREE, PropertyType.STUDIO)).toBe(
      false,
    );
  });
  it('active prixConvenu/partAchatPourcentage/dureeOptionMois pour la location-vente seulement', () => {
    for (const champ of ['prixConvenu', 'partAchatPourcentage', 'dureeOptionMois'] as const) {
      expect(champAnnonceActif(champ, TransactionType.LOCATION_VENTE, PropertyType.MAISON)).toBe(true);
      expect(champAnnonceActif(champ, TransactionType.LOCATION, PropertyType.MAISON)).toBe(false);
      expect(champAnnonceActif(champ, TransactionType.VENTE, PropertyType.MAISON)).toBe(false);
    }
  });
  it('active prixVente pour la vente seulement', () => {
    expect(champAnnonceActif('prixVente', TransactionType.VENTE, PropertyType.MAISON)).toBe(true);
    expect(champAnnonceActif('prixVente', TransactionType.LOCATION, PropertyType.STUDIO)).toBe(false);
  });
  it('active le bloc courteDuree pour la courte durée sur un logement', () => {
    expect(champAnnonceActif('courteDuree', TransactionType.COURTE_DUREE, PropertyType.STUDIO)).toBe(
      true,
    );
    expect(champAnnonceActif('courteDuree', TransactionType.LOCATION, PropertyType.STUDIO)).toBe(false);
  });
  it('n’active pas les pièces pour un terrain', () => {
    expect(champAnnonceActif('nombrePieces', TransactionType.VENTE, PropertyType.TERRAIN_NU)).toBe(
      false,
    );
  });
});
