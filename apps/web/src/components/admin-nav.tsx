'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

const TABS = [
  { href: '/admin', label: 'Tableau de bord' },
  { href: '/admin/kyc', label: 'Vérifications KYC' },
  { href: '/admin/agences', label: 'Agréments d’agences' },
  { href: '/admin/annonces', label: 'Modération des annonces' },
  { href: '/admin/sequestres', label: 'Séquestres & litiges' },
  { href: '/admin/support', label: 'Support' },
  { href: '/admin/services', label: 'Services' },
  { href: '/admin/pack-vente', label: 'Packs vente' },
  { href: '/admin/tarifs', label: 'Tarifs' },
  { href: '/admin/recus', label: 'Reçus' },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-200">
      {TABS.map((tab) => {
        const actif = tab.href === '/admin' ? pathname === '/admin' : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 text-sm font-medium',
              actif
                ? 'border-brand text-brand'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
