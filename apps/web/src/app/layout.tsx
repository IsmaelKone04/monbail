import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'monbail — Louer sans intermédiaire en Côte d’Ivoire',
  description:
    'Plateforme immobilière de particulier à particulier : bailleurs et locataires en direct, séquestre anti-arnaque, caution sécurisée.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0f7b5f',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <Providers>
          <SiteHeader />
          {children}
        </Providers>
      </body>
    </html>
  );
}
