'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { CompteNav } from '@/components/compte-nav';

/**
 * Coquille de l'espace compte : rail de navigation persistant à gauche
 * (bureau) ou barre défilante en tête (mobile), colonne de contenu à droite.
 * Le fil de discussion plein écran gère sa propre hauteur — il sort du rail.
 */
export default function CompteLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const pleinEcran = /^\/compte\/messages\/[^/]+$/.test(pathname);

  if (pleinEcran) return <>{children}</>;

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-x-10 gap-y-5 px-5 py-8 sm:px-6 lg:grid-cols-[212px_minmax(0,1fr)] lg:py-14">
      <CompteNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
