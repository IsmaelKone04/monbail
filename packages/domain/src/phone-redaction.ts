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

/**
 * Lettres « sosies » de chiffres (leetspeak). N'est appliquée qu'à une lettre
 * **collée à un chiffre**, pour ne pas massacrer le texte courant.
 */
const LEET: Record<string, string> = {
  o: '0',
  O: '0',
  l: '1',
  I: '1',
  s: '5',
  S: '5',
  b: '8',
  B: '8',
  g: '9',
  z: '2',
  Z: '2',
  q: '9',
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

// Suite d'au moins 8 chiffres, séparateurs de ponctuation tolérés. Linéaire :
// `\d` obligatoire à chaque itération, séparateur optionnel sans quantificateur imbriqué.
// eslint-disable-next-line security/detect-unsafe-regex
const NUMERO_BRUT = /(?:\+?225[\s.-]?)?(?:\d[\s.-]?){8,}/g;

// Comme NUMERO_BRUT mais tolère UNE lettre parasite entre deux chiffres
// ("07a08b09c10d11", "05 p 4 j 55 p ..."). Toujours linéaire.
// eslint-disable-next-line security/detect-unsafe-regex
const NUMERO_INTERROMPU = /(?:\+?225[\s.-]?)?(?:\d[\s.-]?[a-zà-ÿ]?[\s.-]?){8,}/gi;

// Adresse e-mail, y compris obfusquée ("nom (at) domaine point com").
const EMAIL_BRUT =
  /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]| at )\s*[a-z0-9.-]+\s*(?:\.|\(dot\)|\[dot\]| point )\s*[a-z]{2,}/gi;

// Suffixes d'unité/monnaie fréquents : un token « 150000f » n'est pas un numéro.
const UNITES = new Set(['f', 'fr', 'frs', 'fcfa', 'cfa', 'k', 'm', 'e', 'h', 'j', 'ans', 'an', 'mois', 'm2', 'km']);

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

/**
 * Remplace les lettres sosies de chiffres uniquement lorsqu'elles touchent un
 * chiffre : "o7 o8 o9 1o 11" → "07 08 09 10 11", sans toucher "bonjour".
 */
export function normaliserLeet(texte: string): string {
  const chars = [...texte];
  const chiffreEn = (idx: number): boolean => {
    const c = chars[idx];
    return c !== undefined && c >= '0' && c <= '9';
  };
  // Deux passes : gère les suites de sosies ("o7o" → "070").
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < chars.length; i += 1) {
      const c = chars[i];
      if (c === undefined) continue;
      const sub = LEET[c];
      if (sub && (chiffreEn(i - 1) || chiffreEn(i + 1))) {
        chars[i] = sub;
      }
    }
  }
  return chars.join('');
}

function compter(texte: string, pred: (c: string) => boolean): number {
  let n = 0;
  for (const c of texte) if (pred(c)) n += 1;
  return n;
}

const estChiffre = (c: string): boolean => c >= '0' && c <= '9';
const estLettre = (c: string): boolean => /[a-zà-ÿ]/i.test(c);

/**
 * Masque les tokens « quasi-numéros » : chiffres entrecoupés de lettres parasites
 * ("05p4j55p23k1") ou numéros en leet ("o7o8o9o1o11").
 */
function lettreIsoleeEntreChiffres(token: string): boolean {
  const c = [...token];
  for (let i = 1; i < c.length - 1; i += 1) {
    const prev = c[i - 1];
    const cur = c[i];
    const next = c[i + 1];
    if (
      cur !== undefined &&
      prev !== undefined &&
      next !== undefined &&
      estLettre(cur) &&
      estChiffre(prev) &&
      estChiffre(next)
    ) {
      return true;
    }
  }
  return false;
}

function masquerTokensObfusques(texte: string): { texte: string; trouve: boolean } {
  let trouve = false;
  const out = texte.replace(/\S+/g, (token) => {
    if (token.length > 24) return token;
    const digits = compter(token, estChiffre);
    const lettres = compter(token, estLettre);
    if (lettres === 0) return token;

    // Un suffixe d'unité pur ("150000f", "12500fcfa", "500m2") n'est pas un numéro.
    const suffixe = token.replace(/^[+\d.\s-]+/, '').toLowerCase();
    const suffixePur = /^[a-zà-ÿ]+$/i.test(suffixe) && UNITES.has(suffixe);

    // Cas 1 : ≥ 8 chiffres dans un même token, quoi qu'il en soit.
    if (digits >= 8 && !suffixePur) {
      trouve = true;
      return '[numéro masqué]';
    }
    // Cas 2 : ≥ 5 chiffres ET au moins une lettre isolée coincée entre deux
    // chiffres ("05p4j55p") — signature d'un numéro camouflé, pas d'une référence
    // (les références foncières ont des blocs de lettres, pas des lettres isolées).
    if (digits >= 5 && !suffixePur && lettreIsoleeEntreChiffres(token)) {
      trouve = true;
      return '[numéro masqué]';
    }
    // Cas 3 : leet — après substitution, on obtient 8+ chiffres.
    if (compter(normaliserLeet(token), estChiffre) >= 8) {
      trouve = true;
      return '[numéro masqué]';
    }
    return token;
  });
  return { texte: out, trouve };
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
  const normalise = normaliserLeet(normaliserChiffresEnLettres(texteOriginal));

  const chiffresCount = compter(normalise, estChiffre);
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

  // Masquage : on travaille sur le texte normalisé (leet + lettres → chiffres).
  let texteMasque = normalise;
  const avant = texteMasque;
  texteMasque = texteMasque.replace(NUMERO_BRUT, '[numéro masqué]');
  texteMasque = texteMasque.replace(NUMERO_INTERROMPU, '[numéro masqué]');
  const obf = masquerTokensObfusques(texteMasque);
  texteMasque = obf.texte;
  const numeroMasque = texteMasque !== avant;

  if ((numeroMasque || obf.trouve) && !raisons.includes('SEQUENCE_NUMERIQUE_LONGUE')) {
    raisons.push('NUMERO_OBFUSQUE');
  }

  EMAIL_BRUT.lastIndex = 0;
  if (raisons.includes('ADRESSE_EMAIL')) {
    texteMasque = texteMasque.replace(EMAIL_BRUT, '[adresse masquée]');
  }
  // Si rien n'a été masqué, on rend le texte d'origine (pas la version normalisée).
  if (!numeroMasque && !obf.trouve && !raisons.includes('ADRESSE_EMAIL')) {
    texteMasque = texteOriginal;
  }

  const aNumero =
    raisons.includes('SEQUENCE_NUMERIQUE_LONGUE') || raisons.includes('NUMERO_OBFUSQUE');
  const aObfusque = raisons.includes('NUMERO_OBFUSQUE');
  const aEmail = raisons.includes('ADRESSE_EMAIL');
  const aMotCle = raisons.some((r) => r.startsWith('MOT_CLE:'));
  let severite = 0;
  if (aMotCle) severite += 1;
  if (aEmail) severite += 2;
  if (aNumero) severite += 3;
  if (aObfusque) severite += 1; // le contournement délibéré est un signal fort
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
