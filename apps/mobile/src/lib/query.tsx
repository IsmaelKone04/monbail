import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Client TanStack Query partagé par l'app. Mêmes réglages que le web : données
 * fraîches 30 s, une seule nouvelle tentative sur échec réseau (les connexions
 * mobiles ivoiriennes coupent souvent — inutile de marteler le serveur).
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
