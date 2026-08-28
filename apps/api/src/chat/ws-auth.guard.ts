import { CanActivate, Injectable, type ExecutionContext } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { Socket } from 'socket.io';
import type { RequestUser } from '../common/types/request-user.js';

export interface AuthenticatedSocket extends Socket {
  data: { user?: RequestUser };
}

/**
 * Garde des handlers `@SubscribeMessage` : l'authentification réelle a lieu à la
 * connexion (`ChatGateway.handleConnection`), qui range l'utilisateur dans
 * `client.data.user`. Ici on refuse simplement tout message d'un socket non
 * authentifié (course entre `connect` et `disconnect`).
 */
@Injectable()
export class WsAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const client = context.switchToWs().getClient<AuthenticatedSocket>();
    if (!client.data?.user) {
      throw new WsException('Non authentifié');
    }
    return true;
  }
}
