/**
 * Descripteur **déclaratif** du formulaire de dépôt d'annonce : quelles étapes,
 * quelles sections et quelles règles s'appliquent selon la nature du bien
 * (transaction × catégorie × type). Source unique partagée par l'assistant de
 * création web et la page de modification — pour que « le formulaire s'adapte au
 * type de bien » sans dupliquer la logique dans les composants React.
 */
import {
  categorieDeType,
  courteDureeApplicable,
  plafondsLegauxApplicables,
  regleDeType,
} from './catalogue.js';
import { PropertyCategory, PropertyType, TransactionType } from './enums.js';

/** Grandes sections de saisie. Chaque étape en compose une ou plusieurs. */
export type SectionAnnonce =
  | 'nature'
  | 'descriptif'
  | 'caracteristiques'
  | 'localisation'
  | 'financesLocation'
  | 'financesVente'
  | 'financesLocationVente'
  | 'sejourCourteDuree'
  | 'rattachement'
  | 'photos';

export interface EtapeAnnonce {
  cle: string;
  titre: string;
  description: string;
  sections: SectionAnnonce[];
}

export interface PlanSaisieAnnonce {
  etapes: EtapeAnnonce[];
  /** `nombrePieces` obligatoire ? */
  piecesRequises: boolean;
  /** Le champ « meublé » a-t-il un sens ? */
  meubleAutorise: boolean;
  /** Le meublé est-il imposé (courte durée) ? */
  meubleForce: boolean;
  /** Plafonds loi n°2019-576 (avance / caution ≤ 2 mois) applicables ? */
  plafondsLegaux: boolean;
  /** Référence foncière obligatoire (toute vente) ? */
  referenceFonciereObligatoire: boolean;
  surfaceMin: number;
  surfaceMax: number;
  /** Libellé de la surface selon la famille : « habitable », « au sol »… */
  surfaceLabel: string;
}

/**
 * Combinaisons transaction × catégorie proposées à la première étape. La courte
 * durée est réservée au logement ; on ne « loue pas à la nuitée » un terrain ou
 * un entrepôt.
 */
export interface NatureBien {
  transactionType: TransactionType;
  categorie: PropertyCategory;
  titre: string;
  sousTitre: string;
  /** Type de bien pré-sélectionné pour cette combinaison. */
  typeParDefaut: PropertyType;
}

export const NATURES_DE_BIEN: readonly NatureBien[] = [
  {
    transactionType: TransactionType.LOCATION,
    categorie: PropertyCategory.HABITATION,
    titre: 'Louer un logement',
    sousTitre: 'Bail classique — studio, appartement, villa, cour commune…',
    typeParDefaut: PropertyType.STUDIO,
  },
  {
    transactionType: TransactionType.COURTE_DUREE,
    categorie: PropertyCategory.HABITATION,
    titre: 'Louer en courte durée',
    sousTitre: 'Meublé à la nuitée, type hôtel — sans caution',
    typeParDefaut: PropertyType.STUDIO,
  },
  {
    transactionType: TransactionType.VENTE,
    categorie: PropertyCategory.HABITATION,
    titre: 'Vendre un logement',
    sousTitre: 'Maison, villa, appartement, duplex…',
    typeParDefaut: PropertyType.MAISON,
  },
  {
    transactionType: TransactionType.LOCATION_VENTE,
    categorie: PropertyCategory.HABITATION,
    titre: 'Louer avec option d’achat',
    sousTitre: 'Bail classique — une part de chaque loyer est créditée vers un prix d’achat convenu',
    typeParDefaut: PropertyType.MAISON,
  },
  {
    transactionType: TransactionType.VENTE,
    categorie: PropertyCategory.TERRAIN,
    titre: 'Vendre un terrain',
    sousTitre: 'Parcelle nue ou agricole — référence foncière exigée',
    typeParDefaut: PropertyType.TERRAIN_NU,
  },
  {
    transactionType: TransactionType.LOCATION,
    categorie: PropertyCategory.COMMERCE,
    titre: 'Louer un local commercial',
    sousTitre: 'Magasin, local, entrepôt — bail à montants libres',
    typeParDefaut: PropertyType.MAGASIN,
  },
  {
    transactionType: TransactionType.VENTE,
    categorie: PropertyCategory.COMMERCE,
    titre: 'Vendre un local commercial',
    sousTitre: 'Magasin, local, entrepôt',
    typeParDefaut: PropertyType.LOCAL_COMMERCIAL,
  },
  {
    transactionType: TransactionType.LOCATION,
    categorie: PropertyCategory.TERRAIN,
    titre: 'Louer un terrain',
    sousTitre: 'Parcelle agricole ou d’exploitation',
    typeParDefaut: PropertyType.TERRAIN_AGRICOLE,
  },
];

/** La combinaison transaction × catégorie est-elle proposée ? */
export function natureBienAutorisee(
  transactionType: TransactionType,
  categorie: PropertyCategory,
): boolean {
  return NATURES_DE_BIEN.some(
    (n) => n.transactionType === transactionType && n.categorie === categorie,
  );
}

function surfaceLabel(categorie: PropertyCategory): string {
  switch (categorie) {
    case PropertyCategory.TERRAIN:
      return 'du terrain';
    case PropertyCategory.COMMERCE:
      return 'au sol';
    default:
      return 'habitable';
  }
}

/**
 * Construit le plan de saisie pour une nature de bien donnée. `type` détermine
 * les bornes de surface et l'obligation de renseigner le nombre de pièces.
 */
export function plandeSaisieAnnonce(
  transactionType: TransactionType,
  type: PropertyType,
): PlanSaisieAnnonce {
  const categorie = categorieDeType(type);
  const regle = regleDeType(type);
  const estCourteDuree = transactionType === TransactionType.COURTE_DUREE;
  const estVente = transactionType === TransactionType.VENTE;
  const estLocationVente = transactionType === TransactionType.LOCATION_VENTE;

  const conditionsSection: SectionAnnonce = estCourteDuree
    ? 'sejourCourteDuree'
    : estVente
      ? 'financesVente'
      : estLocationVente
        ? 'financesLocationVente'
        : 'financesLocation';

  const conditionsTitre = estCourteDuree
    ? 'Conditions du séjour'
    : estVente
      ? 'Prix de vente'
      : estLocationVente
        ? 'Loyer & option d’achat'
        : 'Loyer & conditions d’entrée';

  const conditionsDescription = estCourteDuree
    ? 'Tarif à la nuitée, règlement intérieur, horaires, politique d’annulation.'
    : estVente
      ? 'Prix affiché. La négociation se fait ensuite via la messagerie sécurisée.'
      : estLocationVente
        ? 'Loyer mensuel, avance et caution, comme un bail classique, plus le prix d’achat convenu et la part de chaque loyer créditée vers ce prix.'
        : categorie === PropertyCategory.HABITATION
          ? 'Loyer mensuel, avance et caution (plafonnées à 2 mois par la loi n°2019-576).'
          : 'Loyer mensuel, avance et caution — montants libres pour un bail commercial.';

  const etapes: EtapeAnnonce[] = [
    {
      cle: 'nature',
      titre: 'Nature du bien',
      description: 'Ce choix adapte la suite du formulaire.',
      sections: ['nature'],
    },
    {
      cle: 'bien',
      titre: 'Le bien',
      description: 'Décrivez-le et donnez ses caractéristiques.',
      sections: ['descriptif', 'caracteristiques'],
    },
    {
      cle: 'localisation',
      titre: 'Localisation',
      description: 'Adresse déclarée et position précise sur la carte.',
      sections: ['localisation'],
    },
    {
      cle: 'conditions',
      titre: conditionsTitre,
      description: conditionsDescription,
      sections: [conditionsSection],
    },
    {
      cle: 'rattachement',
      titre: 'Preuves & rattachement',
      description:
        estVente || estLocationVente
          ? 'Une référence foncière (ACD, lettre d’attribution, titre) est obligatoire.'
          : 'Au moins un compteur ou une référence foncière — sauf quartier non desservi.',
      sections: ['rattachement'],
    },
    {
      cle: 'photos',
      titre: 'Photos & publication',
      description: 'Ajoutez les photos, vérifiez le récapitulatif, envoyez en modération.',
      sections: ['photos'],
    },
  ];

  return {
    etapes,
    piecesRequises: regle.piecesRequises,
    meubleAutorise: regle.meubleAutorise && !estVente && !estLocationVente,
    meubleForce: estCourteDuree,
    plafondsLegaux: plafondsLegauxApplicables(transactionType, type),
    referenceFonciereObligatoire: estVente || estLocationVente,
    surfaceMin: regle.surfaceMin,
    surfaceMax: regle.surfaceMax,
    surfaceLabel: surfaceLabel(categorie),
  };
}

/** Un champ donné est-il pertinent pour cette nature de bien ? */
export function champAnnonceActif(
  champ:
    | 'nombrePieces'
    | 'meuble'
    | 'loyerMensuel'
    | 'avanceDemandee'
    | 'cautionDemandee'
    | 'prixVente'
    | 'prixConvenu'
    | 'partAchatPourcentage'
    | 'dureeOptionMois'
    | 'courteDuree'
    | 'referenceFonciere',
  transactionType: TransactionType,
  type: PropertyType,
): boolean {
  const plan = plandeSaisieAnnonce(transactionType, type);
  switch (champ) {
    case 'nombrePieces':
      return categorieDeType(type) === PropertyCategory.HABITATION;
    case 'meuble':
      return plan.meubleAutorise;
    case 'loyerMensuel':
    case 'avanceDemandee':
    case 'cautionDemandee':
      return (
        transactionType === TransactionType.LOCATION ||
        transactionType === TransactionType.LOCATION_VENTE
      );
    case 'prixVente':
      return transactionType === TransactionType.VENTE;
    case 'prixConvenu':
    case 'partAchatPourcentage':
    case 'dureeOptionMois':
      return transactionType === TransactionType.LOCATION_VENTE;
    case 'courteDuree':
      return transactionType === TransactionType.COURTE_DUREE && courteDureeApplicable(type);
    case 'referenceFonciere':
      return true;
    default:
      return false;
  }
}
