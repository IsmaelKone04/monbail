import type { KycStatus, OrganisationStatus, UserRole } from '@monbail/domain';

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
