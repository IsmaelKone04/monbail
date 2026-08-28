'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { WS_EVENTS } from '@monbail/domain';
import { WS_URL } from './config';
import { useSession } from './session';

interface ChatSocketValue {
  socket: Socket | null;
  connected: boolean;
}

const ChatSocketContext = createContext<ChatSocketValue>({ socket: null, connected: false });

/**
 * Connexion Socket.IO unique pour toute la session, montée seulement quand
 * l'utilisateur est authentifié. Le jeton d'accès est fourni au handshake via un
 * callback, donc toujours frais même après un rafraîchissement.
 */
export function ChatSocketProvider({ children }: { children: ReactNode }) {
  const { status, getAccessToken } = useSession();
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (status !== 'authenticated') return;

    const socket = io(`${WS_URL}/chat`, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: async (cb: (data: Record<string, unknown>) => void) => {
        cb({ token: (await getAccessToken()) ?? '' });
      },
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [status, getAccessToken]);

  const value = useMemo<ChatSocketValue>(
    () => ({ socket: socketRef.current, connected }),
    [connected],
  );
  return <ChatSocketContext.Provider value={value}>{children}</ChatSocketContext.Provider>;
}

export function useChatSocket(): ChatSocketValue {
  return useContext(ChatSocketContext);
}

/** Abonne un handler à un événement du socket, avec nettoyage automatique. */
export function useChatEvent<T = unknown>(
  event: string,
  handler: (payload: T) => void,
): void {
  const { socket, connected } = useChatSocket();
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    if (!socket) return;
    const listener = (payload: T): void => ref.current(payload);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [socket, connected, event]);
}

export { WS_EVENTS };
