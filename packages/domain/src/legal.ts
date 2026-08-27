import { LEGAL } from './constants.js';

export interface AvanceCautionCheck {
  /** Loyer mensuel de référence (FCFA). */
  loyerMensuel: number;
  /** Montant d'avance demandé (FCFA). */
  avance: number;
  /** Montant de caution demandé (FCFA). */
  caution: number;
}

export interface AvanceCautionResult {
  conforme: boolean;
  avanceMoisEquivalent: number;
  cautionMoisEquivalent: number;
  violations: string[];
}

/**
 * Vérifie la conformité d'une demande d'avance + caution à la loi n°2019-576.
 * monbail refuse à la publication toute annonce non conforme.
 */
export function verifierAvanceCaution(input: AvanceCautionCheck): AvanceCautionResult {
  const { loyerMensuel, avance, caution } = input;
  const violations: string[] = [];

  const avanceMois = loyerMensuel > 0 ? avance / loyerMensuel : Number.POSITIVE_INFINITY;
  const cautionMois = loyerMensuel > 0 ? caution / loyerMensuel : Number.POSITIVE_INFINITY;

  // Tolérance d'arrondi d'un demi-pour-cent du loyer.
  const epsilon = loyerMensuel * 0.005;

  if (avance - LEGAL.MAX_AVANCE_MOIS * loyerMensuel > epsilon) {
    violations.push(
      `L'avance demandée (${avanceMois.toFixed(1)} mois) dépasse le plafond légal de ${LEGAL.MAX_AVANCE_MOIS} mois.`,
    );
  }
  if (caution - LEGAL.MAX_CAUTION_MOIS * loyerMensuel > epsilon) {
    violations.push(
      `La caution demandée (${cautionMois.toFixed(1)} mois) dépasse le plafond légal de ${LEGAL.MAX_CAUTION_MOIS} mois.`,
    );
  }

  return {
    conforme: violations.length === 0,
    avanceMoisEquivalent: Number(avanceMois.toFixed(2)),
    cautionMoisEquivalent: Number(cautionMois.toFixed(2)),
    violations,
  };
}
