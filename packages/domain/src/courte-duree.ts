/**
 * Règles métier de la **location meublée de courte durée** (type hôtel) :
 * tarification à la journée, calcul du prix d'un séjour, chevauchement de dates,
 * barème de remboursement selon la politique d'annulation, et ventilation du
 * séquestre courte durée (sans caution).
 *
 * Les **taux et montants monétaires** (commission, frais de service, fonds de
 * garantie) viennent de la config serveur — jamais codés en dur ici.
 */
import { CancellationPolicy } from './enums.js';

// ── Bornes de saisie ────────────────────────────────────────────────────────

/** Tarif à la journée / nuitée (FCFA) — garde-fou anti-erreur de saisie. */
export const NUITEE_MIN = 3_000;
export const NUITEE_MAX = 2_000_000;

/** Durée d'un séjour, en nuits. */
export const SEJOUR_NUITS_MIN = 1;
export const SEJOUR_NUITS_MAX = 365;

/** Nombre de voyageurs déclarable pour un logement. */
export const CAPACITE_VOYAGEURS_MAX = 30;

/** Remise « séjour prolongé » : plafond (%) et seuil minimal déclenchant. */
export const REMISE_SEJOUR_PROLONGE_MAX_PCT = 50;
export const SEUIL_SEJOUR_PROLONGE_MIN_NUITS = 2;

/**
 * Délai (heures) après l'arrivée confirmée au terme duquel, sans litige ouvert,
 * les fonds du séjour sont libérés à l'hôte.
 */
export const SEJOUR_LIBERATION_DELAI_HEURES = 24;

/**
 * Délai (heures) accordé au voyageur pour payer après acceptation de sa demande
 * par l'hôte. Passé ce délai, la demande expire et les dates sont relâchées.
 */
export const RESERVATION_PAIEMENT_TTL_HEURES = 48;

// ── Dates & nuitées ─────────────────────────────────────────────────────────

const JOUR_MS = 86_400_000;

/** Convertit une date calendaire `AAAA-MM-JJ` en instant UTC minuit. */
export function jourUTC(dateISO: string): number {
  return Date.parse(`${dateISO}T00:00:00.000Z`);
}

/**
 * Nombre de nuits entre une date d'arrivée et une date de départ (intervalle
 * demi-ouvert : la nuit du départ n'est pas comptée). `0` ou négatif si les
 * dates sont incohérentes.
 */
export function nuitsEntre(arriveeISO: string, departISO: string): number {
  const a = jourUTC(arriveeISO);
  const d = jourUTC(departISO);
  if (Number.isNaN(a) || Number.isNaN(d)) return 0;
  return Math.round((d - a) / JOUR_MS);
}

/**
 * Deux séjours se chevauchent-ils ? Intervalles demi-ouverts `[arrivée, départ[`
 * : un départ le 10 et une arrivée le 10 ne se chevauchent pas (rotation le jour
 * même).
 */
export function sejoursSeChevauchent(
  aArrivee: string,
  aDepart: string,
  bArrivee: string,
  bDepart: string,
): boolean {
  return jourUTC(aArrivee) < jourUTC(bDepart) && jourUTC(bArrivee) < jourUTC(aDepart);
}

/** Liste des dates `AAAA-MM-JJ` couvertes par un blocage `[début, fin[`. */
export function joursDeLIntervalle(debutISO: string, finISO: string): string[] {
  const out: string[] = [];
  const debut = jourUTC(debutISO);
  const fin = jourUTC(finISO);
  if (Number.isNaN(debut) || Number.isNaN(fin)) return out;
  for (let t = debut; t < fin; t += JOUR_MS) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

// ── Tarification d'un séjour ────────────────────────────────────────────────

export interface TarifCourteDuree {
  /** Tarif d'une nuitée (journée complète), FCFA. Obligatoire. */
  tarifJournee: number;
  /** Tarif d'une demi-journée, FCFA. Optionnel (séjour sans nuitée). */
  tarifDemiJournee?: number | null;
  /** À partir de ce nombre de nuits, la remise séjour prolongé s'applique. */
  sejourProlongeSeuilNuits?: number | null;
  /** Remise (%) appliquée au sous-total dès le seuil atteint. */
  sejourProlongeRemisePct?: number | null;
}

export interface DevisSejour {
  nbNuits: number;
  /** `true` si le devis porte sur une demi-journée (sans nuitée). */
  demiJournee: boolean;
  /** Prix avant remise. */
  sousTotal: number;
  /** Remise séjour prolongé (FCFA, ≥ 0). */
  remiseSejourProlonge: number;
  /** Prix du séjour facturé au voyageur (hors frais de service monbail). */
  total: number;
}

/**
 * Calcule le prix d'un séjour. Une demi-journée (`demiJournee: true`) facture le
 * `tarifDemiJournee` et ignore les nuits. Sinon `nbNuits × tarifJournee`, avec la
 * remise séjour prolongé si le seuil est atteint.
 */
export function calculerSejour(
  tarif: TarifCourteDuree,
  opts: { nbNuits: number; demiJournee?: boolean },
): DevisSejour {
  if (opts.demiJournee) {
    const total = tarif.tarifDemiJournee ?? Math.round(tarif.tarifJournee / 2);
    return { nbNuits: 0, demiJournee: true, sousTotal: total, remiseSejourProlonge: 0, total };
  }
  const nbNuits = Math.max(0, Math.trunc(opts.nbNuits));
  const sousTotal = nbNuits * tarif.tarifJournee;
  const seuil = tarif.sejourProlongeSeuilNuits ?? 0;
  const pct = tarif.sejourProlongeRemisePct ?? 0;
  const remiseSejourProlonge =
    seuil > 0 && pct > 0 && nbNuits >= seuil
      ? Math.round((sousTotal * Math.min(pct, REMISE_SEJOUR_PROLONGE_MAX_PCT)) / 100)
      : 0;
  return {
    nbNuits,
    demiJournee: false,
    sousTotal,
    remiseSejourProlonge,
    total: sousTotal - remiseSejourProlonge,
  };
}

// ── Séquestre courte durée (sans caution) ───────────────────────────────────

export interface EscrowSejourParams {
  /** Prix du séjour (sortie de `calculerSejour`), FCFA. */
  montantSejour: number;
  /** Taux de commission séquestre (fraction, ex. 0.08). */
  tauxCommission: number;
  /** Frais de service fixe payé par le voyageur (FCFA). */
  fraisServiceFixe: number;
  /** Part de la commission reversée au fonds de garantie (fraction, ex. 0.15). */
  tauxFondsGarantie: number;
}

export interface EscrowSejourBreakdown {
  montantSejour: number;
  fraisService: number;
  /** Commission brute prélevée sur le montant du séjour. */
  commission: number;
  /** Part de la commission versée au fonds de garantie. */
  fondsGarantie: number;
  /** Commission réellement conservée par monbail. */
  commissionNette: number;
  /** Ce que le voyageur dépose dans le séquestre. */
  totalADeposer: number;
  /** Ce qui est libéré à l'hôte à l'arrivée (montant du séjour − commission). */
  netHote: number;
}

export function calculerEscrowSejour(p: EscrowSejourParams): EscrowSejourBreakdown {
  const commission = Math.round(p.montantSejour * p.tauxCommission);
  const fondsGarantie = Math.round(commission * p.tauxFondsGarantie);
  return {
    montantSejour: p.montantSejour,
    fraisService: p.fraisServiceFixe,
    commission,
    fondsGarantie,
    commissionNette: commission - fondsGarantie,
    totalADeposer: p.montantSejour + p.fraisServiceFixe,
    netHote: p.montantSejour - commission,
  };
}

// ── Barème d'annulation ─────────────────────────────────────────────────────

/**
 * Seuils de remboursement par politique. Chaque palier : « au moins N jours
 * avant l'arrivée → part du montant du séjour remboursée au voyageur ». La liste
 * est triée du plus exigeant au plus souple.
 */
export const BAREME_ANNULATION: Record<
  CancellationPolicy,
  ReadonlyArray<{ joursAvant: number; remboursePct: number }>
> = {
  [CancellationPolicy.FLEXIBLE]: [
    { joursAvant: 1, remboursePct: 100 },
    { joursAvant: 0, remboursePct: 0 },
  ],
  [CancellationPolicy.MODEREE]: [
    { joursAvant: 5, remboursePct: 100 },
    { joursAvant: 1, remboursePct: 50 },
    { joursAvant: 0, remboursePct: 0 },
  ],
  [CancellationPolicy.STRICTE]: [
    { joursAvant: 14, remboursePct: 100 },
    { joursAvant: 7, remboursePct: 50 },
    { joursAvant: 0, remboursePct: 0 },
  ],
};

export interface RepartitionAnnulation {
  /** Part (%) du montant du séjour remboursée au voyageur. */
  remboursePct: number;
  /** Remboursé au voyageur (FCFA) : part du séjour + jamais les frais de service. */
  remboursementVoyageur: number;
  /** Versé à l'hôte (FCFA) : la retenue, nette de commission. */
  versementHote: number;
  /** Conservé par monbail (FCFA) : frais de service + commission sur la retenue. */
  produitMonbail: number;
}

/**
 * Nombre de jours calendaires entiers entre maintenant et la date d'arrivée.
 * Négatif si l'arrivée est passée.
 */
export function joursAvantArrivee(arriveeISO: string, maintenant: Date = new Date()): number {
  return Math.floor((jourUTC(arriveeISO) - maintenant.getTime()) / JOUR_MS);
}

/**
 * Applique le barème d'annulation d'une réservation **payée** annulée par le
 * voyageur. `fraisService` n'est jamais remboursé. La retenue sur le séjour est
 * partagée entre l'hôte (dédommagement) et monbail (commission sur la retenue).
 */
export function politiqueRemboursement(
  politique: CancellationPolicy,
  jours: number,
  montants: { montantSejour: number; fraisService: number; tauxCommission: number },
): RepartitionAnnulation {
  const paliers = BAREME_ANNULATION[politique];
  const palier = paliers.find((p) => jours >= p.joursAvant) ?? paliers[paliers.length - 1]!;
  const remboursePct = palier.remboursePct;

  const remboursementSejour = Math.round((montants.montantSejour * remboursePct) / 100);
  const retenue = montants.montantSejour - remboursementSejour;
  const commissionRetenue = Math.round(retenue * montants.tauxCommission);

  return {
    remboursePct,
    remboursementVoyageur: remboursementSejour,
    versementHote: retenue - commissionRetenue,
    produitMonbail: montants.fraisService + commissionRetenue,
  };
}
