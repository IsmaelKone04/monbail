/**
 * Détection et masquage des tentatives de partage de coordonnées dans le chat.
 * Objectif : garder les numéros personnels privés et limiter le contournement
 * de la plateforme (faille FT-16 / FB-09).
 *
 * La détection est volontairement large ; un faux positif masque un fragment de
 * message, ce qui est acceptable au regard du risque d'arnaque hors plateforme.
 */

const MOTS_CHIFFRES: Record<string, string> = {
  zero: '0',
  zéro: '0',
  un: '1',
  deux: '2',
  trois: '3',
  quatre: '4',
  cinq: '5',
  six: '6',
  sept: '7',
  huit: '8',
  neuf: '9',
};

/** Mots-clés qui déclenchent un avertissement anti-arnaque dans le fil. */
export const MOTS_CLES_SENSIBLES = [
  'whatsapp',
  'whatsap',
  'watsap',
  'telegram',
  'appelle',
  'appel moi',
  'appelle moi',
  'call me',
  'western union',
  'ria',
  'moneygram',
  'espèce',
  'especes',
  'cash',
  'avance cash',
  'de la main à la main',
  'orange money',
  'wave',
  'momo',
  'moov money',
  'numéro',
  'mon contact',
];

// Linéaire : `\d` est obligatoire à chaque itération et le séparateur optionnel
// ne peut pas provoquer de retour arrière catastrophique (pas de quantificateur imbriqué).
// eslint-disable-next-line security/detect-unsafe-regex
const NUMERO_BRUT = /(?:\+?225[\s.-]?)?(?:\d[\s.-]?){8,}/g;

// Adresse e-mail, y compris obfusquée ("nom (at) domaine point com").
const EMAIL_BRUT =
  /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]| at )\s*[a-z0-9.-]+\s*(?:\.|\(dot\)|\[dot\]| point )\s*[a-z]{2,}/gi;

/**
 * Convertit les chiffres écrits en toutes lettres en chiffres, pour révéler les
 * numéros dissimulés ("zéro sept huit...").
 */
export function normaliserChiffresEnLettres(texte: string): string {
  return texte.replace(
    /\b(zero|zéro|un|deux|trois|quatre|cinq|six|sept|huit|neuf)\b/gi,
    (m) => MOTS_CHIFFRES[m.toLowerCase()] ?? m,
  );
}

export interface AnalyseMessage {
  /** Le message contient-il un contenu à masquer ? */
  suspect: boolean;
  /** Le message avec les numéros/e-mails remplacés par un marqueur. */
  texteMasque: string;
  /** Raisons de la détection (pour le back-office anti-fraude). */
  raisons: string[];
  /**
   * Gravité de 0 (anodin) à 5 (arnaque hors plateforme quasi certaine).
   * Un score ≥ 3 déclenche un signalement anti-fraude côté serveur.
   */
  severite: number;
}

export function analyserMessageChat(texteOriginal: string): AnalyseMessage {
  const raisons: string[] = [];
  const normalise = normaliserChiffresEnLettres(texteOriginal);

  // Comptage brut de chiffres : 8+ chiffres au total ⇒ probable numéro.
  // (Comptage par caractère, sans expression régulière, pour rester linéaire
  // même sur un message volumineux.)
  let chiffresCount = 0;
  for (let i = 0; i < normalise.length; i += 1) {
    const code = normalise.charCodeAt(i);
    if (code >= 48 && code <= 57) chiffresCount += 1;
  }
  if (chiffresCount >= 8) {
    raisons.push('SEQUENCE_NUMERIQUE_LONGUE');
  }

  const bas = normalise.toLowerCase();
  for (const mot of MOTS_CLES_SENSIBLES) {
    if (bas.includes(mot)) {
      raisons.push(`MOT_CLE:${mot}`);
      break;
    }
  }

  EMAIL_BRUT.lastIndex = 0;
  if (EMAIL_BRUT.test(texteOriginal)) {
    raisons.push('ADRESSE_EMAIL');
  }

  let texteMasque = texteOriginal;
  if (raisons.includes('SEQUENCE_NUMERIQUE_LONGUE')) {
    // On masque sur le texte normalisé puis on retombe sur l'original épuré.
    texteMasque = normaliserChiffresEnLettres(texteMasque).replace(NUMERO_BRUT, '[numéro masqué]');
  }
  if (raisons.includes('ADRESSE_EMAIL')) {
    texteMasque = texteMasque.replace(EMAIL_BRUT, '[adresse masquée]');
  }

  const aNumero = raisons.includes('SEQUENCE_NUMERIQUE_LONGUE');
  const aEmail = raisons.includes('ADRESSE_EMAIL');
  const aMotCle = raisons.some((r) => r.startsWith('MOT_CLE:'));
  let severite = 0;
  if (aMotCle) severite += 1;
  if (aEmail) severite += 2;
  if (aNumero) severite += 3;
  if ((aNumero || aEmail) && aMotCle) severite += 1;
  if (declencheAvertissementArnaque(texteOriginal) && (aNumero || aEmail)) severite += 1;

  return {
    suspect: raisons.length > 0,
    texteMasque,
    raisons,
    severite: Math.min(5, severite),
  };
}

/** Faut-il afficher l'encart d'avertissement anti-arnaque sous ce message ? */
export function declencheAvertissementArnaque(texte: string): boolean {
  const bas = normaliserChiffresEnLettres(texte).toLowerCase();
  if (/\b(avance|caution|acompte|réserv)/.test(bas) && /\b(cash|espèce|hors|direct)/.test(bas)) {
    return true;
  }
  return MOTS_CLES_SENSIBLES.some((m) => bas.includes(m));
}
