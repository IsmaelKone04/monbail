import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@monbail/domain';

export const ROLES_KEY = 'roles';

/** Restreint une route à un ou plusieurs rôles (voir `RolesGuard`). */
export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
