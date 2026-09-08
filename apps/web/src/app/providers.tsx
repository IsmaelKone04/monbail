'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ChatSocketProvider } from '@/lib/chat-socket';
import { SessionProvider } from '@/lib/session';
import { MotionProvider } from '@/lib/motion';

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
        <ChatSocketProvider>
          <MotionProvider>{children}</MotionProvider>
        </ChatSocketProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
