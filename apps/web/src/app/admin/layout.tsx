import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin-nav';

/** Coquille de l'espace d'administration — rail persistant + colonne de contenu. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-x-10 gap-y-5 px-5 py-8 sm:px-6 lg:grid-cols-[232px_minmax(0,1fr)] lg:py-14">
      <AdminNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
