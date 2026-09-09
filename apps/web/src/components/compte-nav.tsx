'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';

type Item = { href: string; label: string };

function useGroupes(): { suivi: Item[]; parametres: Item[] } {
  const { user } = useSession();
  const gere = user?.role === 'PROPRIETAIRE' || user?.role === 'GESTIONNAIRE';

  const suivi: Item[] = [
    { href: '/compte', label: 'Tableau de bord' },
    ...(gere ? [{ href: '/compte/annonces', label: 'Mes annonces' }] : []),
    { href: '/compte/sequestres', label: 'Séquestres' },
    { href: '/compte/reservations', label: 'Réservations' },
    { href: '/compte/messages', label: 'Messages' },
    { href: '/compte/recherches', label: 'Recherches & alertes' },
    { href: '/compte/recus', label: 'Reçus' },
    { href: '/compte/services', label: 'Services' },
    { href: '/compte/support', label: 'Support' },
    { href: '/compte/score', label: 'monbail Score' },
  ];

  const parametres: Item[] = [
    { href: '/compte/profil', label: 'Profil' },
    { href: '/compte/verification', label: 'Vérification d’identité' },
    ...(gere ? [{ href: '/compte/agence', label: 'Mon agence' }] : []),
    { href: '/compte/mot-de-passe', label: 'Mot de passe' },
    ...(user?.role === 'ADMIN' ? [{ href: '/admin', label: 'Administration' }] : []),
  ];

  return { suivi, parametres };
}

const estActif = (pathname: string, href: string): boolean =>
  href === '/compte'
    ? pathname === '/compte'
    : pathname === href || pathname.startsWith(`${href}/`);

export function CompteNav() {
  const pathname = usePathname();
  const { suivi, parametres } = useGroupes();
  const tous = [...suivi, ...parametres];

  return (
    <>
      {/* Rail latéral — bureau */}
      <aside className="hidden lg:block">
        <nav className="sticky top-24 space-y-6">
          <ul className="space-y-0.5">
            {suivi.map((item) => (
              <NavItem key={item.href} item={item} actif={estActif(pathname, item.href)} />
            ))}
          </ul>
          <div className="h-px bg-ink/[0.07]" />
          <ul className="space-y-0.5">
            {parametres.map((item) => (
              <NavItem key={item.href} item={item} actif={estActif(pathname, item.href)} />
            ))}
          </ul>
        </nav>
      </aside>

      {/* Barre défilante — mobile */}
      <nav className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 sm:-mx-6 sm:px-6 lg:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tous.map((item) => {
          const actif = estActif(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-colors duration-fast ease-out',
                actif
                  ? 'bg-ink text-surface'
                  : 'bg-sunken text-muted hover:text-ink',
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function NavItem({ item, actif }: { item: Item; actif: boolean }) {
  return (
    <li>
      <Link
        href={item.href}
        aria-current={actif ? 'page' : undefined}
        className={cn(
          'block rounded-sm px-3 py-2 text-[13px] transition-colors duration-fast ease-out',
          actif
            ? 'bg-ink/[0.04] font-medium text-ink'
            : 'text-muted hover:bg-ink/[0.03] hover:text-ink',
        )}
      >
        {item.label}
      </Link>
    </li>
  );
}
