import { z } from 'zod';
import { UserRole } from '../enums.js';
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

export const refreshSchema = z.object({
  refreshToken: z.string().min(20),
});
export type RefreshInput = z.infer<typeof refreshSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  accessTokenExpiresIn: z.number(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

export interface JwtPayload {
  sub: string;
  role: UserRole;
  kyc: string;
  /** id de l'organisation (agence) si compte gestionnaire. */
  org?: string;
}
