import type { KycStatus, UserRole } from '@monbail/domain';

/** Identité authentifiée attachée à `request.user` par la stratégie JWT. */
export interface RequestUser {
  id: string;
  role: UserRole;
  kycStatus: KycStatus;
  organisationId: string | null;
}
