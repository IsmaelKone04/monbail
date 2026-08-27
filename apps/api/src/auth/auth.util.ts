import type { User } from '@prisma/client';
import type { AuthUser, KycStatus, UserRole } from '@monbail/domain';

/** Projette une ligne `User` vers l'identité publique renvoyée au client. */
export function toAuthUser(user: User, organisationId: string | null): AuthUser {
  return {
    id: user.id,
    phone: user.phone,
    fullName: user.fullName,
    email: user.email,
    role: user.role as UserRole,
    kycStatus: user.kycStatus as KycStatus,
    organisationId,
  };
}
