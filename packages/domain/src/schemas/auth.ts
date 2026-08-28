import { z } from 'zod';
import { KycStatus, UserRole } from '../enums.js';
import { password, phoneCI } from './common.js';

/** Rôle choisi à l'inscription : Locataire ou Propriétaire (Gestionnaire = onboarding entreprise dédié). */
export const registerRole = z.enum([UserRole.LOCATAIRE, UserRole.PROPRIETAIRE]);

export const registerSchema = z.object({
  phone: phoneCI,
  password,
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().optional(),
  role: registerRole,
  acceptCGU: z.literal(true, { errorMap: () => ({ message: 'Vous devez accepter les CGU' }) }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  phone: phoneCI,
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Le jeton de rafraîchissement peut arriver dans le corps (clients mobile / API)
 * **ou** dans un cookie `httpOnly` posé pour le web. Il est donc optionnel, et un
 * corps totalement absent (cas du web) est toléré ; le contrôleur exige ensuite
 * au moins l'une des deux sources.
 */
export const refreshSchema = z.preprocess(
  (v) => (v == null ? {} : v),
  z.object({
    refreshToken: z.string().min(20).optional(),
  }),
);
export type RefreshInput = z.infer<typeof refreshSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  accessTokenExpiresIn: z.number(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

/** Identité renvoyée au client après authentification (jamais le hash du mot de passe). */
export const authUserSchema = z.object({
  id: z.string().uuid(),
  phone: z.string(),
  fullName: z.string(),
  email: z.string().nullable(),
  role: z.nativeEnum(UserRole),
  kycStatus: z.nativeEnum(KycStatus),
  organisationId: z.string().uuid().nullable(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const authSessionSchema = z.object({
  user: authUserSchema,
  tokens: authTokensSchema,
});
export type AuthSession = z.infer<typeof authSessionSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: password,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'Le nouveau mot de passe doit différer de l’actuel',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export interface JwtPayload {
  sub: string;
  role: UserRole;
  kyc: string;
  /** id de l'organisation (agence) si compte gestionnaire. */
  org?: string;
}
