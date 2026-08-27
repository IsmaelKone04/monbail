import type {
  Commune,
  KycStatus,
  ListingReportMotif,
  ListingStatus,
  OrganisationStatus,
  PropertyType,
  UserRole,
  VerificationLevel,
} from '@monbail/domain';

export const KYC_LABEL: Record<KycStatus, string> = {
  NON_VERIFIE: 'Non vérifiée',
  EN_COURS: 'En cours de vérification',
  VERIFIE: 'Identité vérifiée',
  REJETE: 'Dossier rejeté',
  SUSPENDU: 'Dossier suspendu',
};

export const KYC_TONE: Record<KycStatus, 'neutral' | 'success' | 'warning' | 'danger'> = {
  NON_VERIFIE: 'neutral',
  EN_COURS: 'warning',
  VERIFIE: 'success',
  REJETE: 'danger',
  SUSPENDU: 'danger',
};

export const ROLE_LABEL: Record<UserRole, string> = {
  LOCATAIRE: 'Locataire',
  PROPRIETAIRE: 'Propriétaire',
  GESTIONNAIRE: 'Gestionnaire (agence)',
  ADMIN: 'Administrateur',
};

export const ORG_LABEL: Record<OrganisationStatus, string> = {
  EN_ATTENTE: 'En attente d’agrément',
  AGREEE: 'Agréée',
  SUSPENDUE: 'Suspendue',
  REJETEE: 'Rejetée',
};

export const DOC_LABEL: Record<string, string> = {
  CNI_RECTO: 'CNI — recto',
  CNI_VERSO: 'CNI — verso',
  PASSEPORT: 'Passeport',
  SELFIE: 'Selfie',
  TITRE_PROPRIETE: 'Titre de propriété',
  ATTESTATION_VILLAGEOISE: 'Attestation villageoise',
  MANDAT_GESTION: 'Mandat de gestion',
  RCCM: 'Registre du commerce (RCCM)',
  AGREMENT: 'Agrément',
  CARTE_PRO: 'Carte professionnelle',
  ATTESTATION_FISCALE: 'Attestation fiscale',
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

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  BROUILLON: 'Brouillon',
  EN_MODERATION: 'En modération',
  PUBLIEE: 'Publiée',
  RESERVEE: 'Réservée',
  LOUEE: 'Louée',
  LIBEREE: 'Retirée',
  SUSPENDUE: 'Suspendue',
  REJETEE: 'Rejetée',
  EN_LITIGE: 'En litige',
};

export const LISTING_STATUS_TONE: Record<
  ListingStatus,
  'neutral' | 'success' | 'warning' | 'danger' | 'brand'
> = {
  BROUILLON: 'neutral',
  EN_MODERATION: 'warning',
  PUBLIEE: 'success',
  RESERVEE: 'brand',
  LOUEE: 'brand',
  LIBEREE: 'neutral',
  SUSPENDUE: 'danger',
  REJETEE: 'danger',
  EN_LITIGE: 'danger',
};

export const VERIF_LABEL: Record<VerificationLevel, string> = {
  NON_VERIFIE: 'Non vérifiée',
  DOCUMENTS_VERIFIES: 'Documents vérifiés',
  PROPRIETE_VERIFIEE_SUR_PLACE: 'Propriété vérifiée sur place',
  MANDAT_AGENCE_VERIFIE: 'Mandat d’agence vérifié',
};

export const REPORT_MOTIF_LABEL: Record<ListingReportMotif, string> = {
  BIEN_EN_LITIGE: 'Bien en litige / succession',
  PHOTOS_VOLEES: 'Photos volées / réutilisées',
  DEJA_LOUE: 'Bien déjà loué',
  FAUX_PROPRIETAIRE: 'Faux propriétaire',
  PRIX_ABUSIF: 'Prix ou conditions abusives',
  COORDONNEES_DANS_ANNONCE: 'Numéro de téléphone dans l’annonce',
  AUTRE: 'Autre',
};

export function formatXOF(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
