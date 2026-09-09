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

const estActif = (pathname: string, href: string): boolean =>
  href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

export function AdminNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Rail latéral — bureau */}
      <aside className="hidden lg:block">
        <nav className="sticky top-24 space-y-0.5">
          <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
            Administration
          </p>
          {TABS.map((tab) => {
            const actif = estActif(pathname, tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={actif ? 'page' : undefined}
                className={cn(
                  'block rounded-sm px-3 py-2 text-[13px] transition-colors duration-fast ease-out',
                  actif
                    ? 'bg-ink/[0.04] font-medium text-ink'
                    : 'text-muted hover:bg-ink/[0.03] hover:text-ink',
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Barre défilante — mobile */}
      <nav className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 sm:-mx-6 sm:px-6 lg:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((tab) => {
          const actif = estActif(pathname, tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-colors duration-fast ease-out',
                actif ? 'bg-ink text-surface' : 'bg-sunken text-muted hover:text-ink',
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
