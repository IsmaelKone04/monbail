import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  verifyResetOtpSchema,
} from './auth.js';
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

describe('refreshSchema', () => {
  it('tolère un corps absent (flux cookie du web)', () => {
    expect(refreshSchema.safeParse(undefined).success).toBe(true);
    expect(refreshSchema.safeParse(null).success).toBe(true);
    expect(refreshSchema.parse({})).toEqual({});
  });

  it('accepte un jeton dans le corps (flux mobile / API)', () => {
    const token = 'r'.repeat(40);
    expect(refreshSchema.parse({ refreshToken: token })).toEqual({ refreshToken: token });
  });

  it('rejette un jeton manifestement trop court', () => {
    expect(refreshSchema.safeParse({ refreshToken: 'court' }).success).toBe(false);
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

describe('forgotPasswordSchema', () => {
  it('normalise le numéro et applique le canal SMS par défaut', () => {
    const parsed = forgotPasswordSchema.parse({ identifiant: '07 01 02 03 04' });
    expect(parsed).toEqual({ identifiant: '+2250701020304', canal: 'SMS' });
  });

  it('accepte le canal EMAIL explicite', () => {
    expect(forgotPasswordSchema.parse({ identifiant: '0701020304', canal: 'EMAIL' }).canal).toBe(
      'EMAIL',
    );
  });

  it('refuse un canal inconnu', () => {
    expect(
      forgotPasswordSchema.safeParse({ identifiant: '0701020304', canal: 'PIGEON' }).success,
    ).toBe(false);
  });
});

describe('verifyResetOtpSchema', () => {
  it('accepte un code à 6 chiffres, espaces tolérés', () => {
    expect(verifyResetOtpSchema.parse({ identifiant: '0701020304', code: '12 34 56' }).code).toBe(
      '123456',
    );
  });

  it('rejette un code trop court ou non numérique', () => {
    expect(verifyResetOtpSchema.safeParse({ identifiant: '0701020304', code: '123' }).success).toBe(
      false,
    );
    expect(
      verifyResetOtpSchema.safeParse({ identifiant: '0701020304', code: 'abcdef' }).success,
    ).toBe(false);
  });
});

describe('resetPasswordSchema', () => {
  it('exige un jeton et un mot de passe valide', () => {
    const r = resetPasswordSchema.safeParse({ resetToken: 'x'.repeat(24), password: 'motdepasse1' });
    expect(r.success).toBe(true);
  });

  it('rejette un mot de passe faible', () => {
    expect(
      resetPasswordSchema.safeParse({ resetToken: 'x'.repeat(24), password: 'court' }).success,
    ).toBe(false);
  });

  it('rejette un jeton manifestement trop court', () => {
    expect(resetPasswordSchema.safeParse({ resetToken: 'court', password: 'motdepasse1' }).success).toBe(
      false,
    );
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

  it('rejette un fichier de plus de 300 Mo (borne large — le plafond réel par contexte est appliqué côté serveur)', () => {
    const r = uploadSignSchema.safeParse({
      purpose: 'KYC',
      filename: 'x.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 301 * 1024 * 1024,
    });
    expect(r.success).toBe(false);
  });
});
