import { describe, expect, it } from 'vitest';
import { changePasswordSchema, loginSchema, registerSchema } from './auth.js';
import { kycSubmitSchema } from './user.js';
import { uploadSignSchema } from './upload.js';

describe('registerSchema', () => {
  it('normalise le numéro ivoirien en +225XXXXXXXXXX', () => {
    const parsed = registerSchema.parse({
      phone: '07 01 02 03 04',
      password: 'motdepasse1',
      fullName: 'Awa Traoré',
      role: 'LOCATAIRE',
      acceptCGU: true,
    });
    expect(parsed.phone).toBe('+2250701020304');
  });

  it('refuse un rôle GESTIONNAIRE à l’inscription', () => {
    expect(() =>
      registerSchema.parse({
        phone: '0701020304',
        password: 'motdepasse1',
        fullName: 'X Y',
        role: 'GESTIONNAIRE',
        acceptCGU: true,
      }),
    ).toThrow();
  });

  it('exige l’acceptation des CGU', () => {
    const r = registerSchema.safeParse({
      phone: '0701020304',
      password: 'motdepasse1',
      fullName: 'X Y',
      role: 'LOCATAIRE',
      acceptCGU: false,
    });
    expect(r.success).toBe(false);
  });

  it('rejette un mot de passe sans chiffre', () => {
    const r = registerSchema.safeParse({
      phone: '0701020304',
      password: 'motdepasse',
      fullName: 'X Y',
      role: 'LOCATAIRE',
      acceptCGU: true,
    });
    expect(r.success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('accepte numéro + mot de passe', () => {
    expect(loginSchema.parse({ phone: '0701020304', password: 'x' }).phone).toBe('+2250701020304');
  });
});

describe('changePasswordSchema', () => {
  it('refuse un nouveau mot de passe identique à l’actuel', () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: 'motdepasse1',
      newPassword: 'motdepasse1',
    });
    expect(r.success).toBe(false);
  });
});

describe('kycSubmitSchema', () => {
  it('exige au moins une pièce et un compte Mobile Money', () => {
    const r = kycSubmitSchema.safeParse({ documents: [], mobileMoney: undefined });
    expect(r.success).toBe(false);
  });

  it('valide un dossier complet', () => {
    const r = kycSubmitSchema.safeParse({
      documents: [{ type: 'CNI_RECTO', storageKey: 'kyc/u/1.jpg' }],
      mobileMoney: { operator: 'WAVE', phone: '0701020304', accountName: 'AWA TRAORE' },
    });
    expect(r.success).toBe(true);
  });
});

describe('uploadSignSchema', () => {
  it('rejette un type MIME non autorisé', () => {
    const r = uploadSignSchema.safeParse({
      purpose: 'KYC',
      filename: 'x.exe',
      contentType: 'application/octet-stream',
      sizeBytes: 10,
    });
    expect(r.success).toBe(false);
  });

  it('rejette un fichier de plus de 20 Mo', () => {
    const r = uploadSignSchema.safeParse({
      purpose: 'KYC',
      filename: 'x.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 21 * 1024 * 1024,
    });
    expect(r.success).toBe(false);
  });
});
