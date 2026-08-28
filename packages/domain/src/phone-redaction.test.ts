import { describe, expect, it } from 'vitest';
import {
  analyserMessageChat,
  declencheAvertissementArnaque,
  normaliserChiffresEnLettres,
} from './phone-redaction.js';
import { verifierAvanceCaution } from './legal.js';

describe('normaliserChiffresEnLettres', () => {
  it('convertit les chiffres écrits en toutes lettres', () => {
    expect(normaliserChiffresEnLettres('zéro sept zéro huit')).toBe('0 7 0 8');
  });
});

describe('analyserMessageChat', () => {
  it('masque un numéro en clair', () => {
    const r = analyserMessageChat('Appelle-moi au 07 08 09 10 11');
    expect(r.suspect).toBe(true);
    expect(r.texteMasque).toContain('[numéro masqué]');
  });

  it('détecte un numéro dissimulé en lettres', () => {
    const r = analyserMessageChat('mon whatsapp zéro sept zéro huit zéro neuf un zéro un un');
    expect(r.suspect).toBe(true);
    expect(r.severite).toBeGreaterThanOrEqual(3);
  });

  it('masque une adresse e-mail même obfusquée', () => {
    const r = analyserMessageChat('écris-moi à jean.kone (at) gmail point com');
    expect(r.suspect).toBe(true);
    expect(r.raisons).toContain('ADRESSE_EMAIL');
    expect(r.texteMasque).toContain('[adresse masquée]');
  });

  it('laisse passer un message anodin', () => {
    const r = analyserMessageChat('Bonjour, le studio est-il toujours disponible ?');
    expect(r.suspect).toBe(false);
    expect(r.severite).toBe(0);
    expect(r.texteMasque).toBe('Bonjour, le studio est-il toujours disponible ?');
  });

  it('donne la gravité maximale à une offre de paiement cash avec numéro', () => {
    const r = analyserMessageChat(
      'payez l’avance en cash directement, appelle-moi au 07 08 09 10 11',
    );
    expect(r.severite).toBe(5);
  });
});

describe('declencheAvertissementArnaque', () => {
  it('alerte sur une proposition de paiement hors plateforme', () => {
    expect(declencheAvertissementArnaque('on fait l’avance en cash direct')).toBe(true);
  });
});

describe('verifierAvanceCaution', () => {
  it('accepte 2 mois + 2 mois', () => {
    const r = verifierAvanceCaution({ loyerMensuel: 100_000, avance: 200_000, caution: 200_000 });
    expect(r.conforme).toBe(true);
  });
  it('refuse 6 mois d’avance', () => {
    const r = verifierAvanceCaution({ loyerMensuel: 100_000, avance: 600_000, caution: 200_000 });
    expect(r.conforme).toBe(false);
    expect(r.violations).toHaveLength(1);
  });
});
