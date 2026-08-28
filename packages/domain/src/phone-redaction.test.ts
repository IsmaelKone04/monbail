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

  it('masque un numéro entrecoupé de lettres parasites (C2)', () => {
    const r = analyserMessageChat('mon tel: 05p4j55p tu peux joindre');
    expect(r.suspect).toBe(true);
    expect(r.raisons).toContain('NUMERO_OBFUSQUE');
    expect(r.texteMasque).toContain('[numéro masqué]');
    expect(r.texteMasque).not.toContain('05p4j55p');
    expect(r.severite).toBeGreaterThanOrEqual(4);
  });

  it('ne masque pas une référence foncière (blocs de lettres, pas isolées)', () => {
    const r = analyserMessageChat('la parcelle porte la référence TF12345COCODYRIV4');
    expect(r.texteMasque).toContain('TF12345COCODYRIV4');
  });

  it('masque un numéro écrit en leetspeak (C2)', () => {
    const r = analyserMessageChat('joins-moi : o7 o8 o9 1o 11');
    expect(r.suspect).toBe(true);
    expect(r.texteMasque).toContain('[numéro masqué]');
  });

  it('ne masque pas un prix collé à une unité', () => {
    const r = analyserMessageChat('je propose 150000f par mois, ça te va ?');
    expect(r.suspect).toBe(false);
    expect(r.texteMasque).toBe('je propose 150000f par mois, ça te va ?');
  });

  it('ne masque pas un horaire ni un étage', () => {
    const r = analyserMessageChat('rdv samedi 15h30 au 8e étage bâtiment B');
    expect(r.suspect).toBe(false);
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
