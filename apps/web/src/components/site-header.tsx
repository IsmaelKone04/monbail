'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Bell, LogOut, Menu, MessageSquare } from 'lucide-react';
import { useSession } from '@/lib/session';
import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetClose,
  SheetContent,
  SheetTrigger,
} from '@/components/ui';
import { useConversations, useNotifications } from '@/lib/queries';
import { KYC_LABEL, KYC_TONE } from '@/lib/labels';
import { cn } from '@/lib/cn';

const PUBLIC_LINKS = [
  { href: '/annonces', label: 'Annonces' },
  { href: '/assistant-budget', label: 'Assistant budget' },
  { href: '/barometre', label: 'Baromètre' },
  { href: '/services', label: 'Services' },
  { href: '/tarifs', label: 'Tarifs' },
  { href: '/aide', label: 'Aide' },
];

function accountLinks(role?: string) {
  const links = [{ href: '/compte', label: 'Mon compte' }];
  if (role === 'PROPRIETAIRE' || role === 'GESTIONNAIRE') {
    links.push({ href: '/compte/annonces', label: 'Mes annonces' });
  }
  links.push(
    { href: '/compte/recherches', label: 'Mes recherches' },
    { href: '/compte/sequestres', label: 'Mes séquestres' },
    { href: '/compte/reservations', label: 'Mes réservations' },
    { href: '/compte/recus', label: 'Mes reçus' },
    { href: '/compte/services', label: 'Mes services' },
    { href: '/compte/support', label: 'Support' },
  );
  if (role === 'ADMIN') links.push({ href: '/admin', label: 'Administration' });
  return links;
}

function NavLink({
  href,
  label,
  active,
  onClick,
}: {
  href: string;
  label: string;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        'relative text-sm transition-colors duration-fast ease-out',
        active ? 'text-ink' : 'text-muted hover:text-ink',
      )}
    >
      {label}
    </Link>
  );
}

export function SiteHeader() {
  const { status, user, logout } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { data: notifs } = useNotifications();
  const { data: conversations } = useConversations();
  const messagesNonLus = (conversations ?? []).reduce((sum, c) => sum + c.nonLus, 0);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  async function onLogout(): Promise<void> {
    await logout();
    setOpen(false);
    router.push('/');
  }

  const links = accountLinks(user?.role);

  return (
    <header className="glass sticky top-0 z-40 border-b border-ink/[0.06]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
        <Link
          href="/"
          className="text-[17px] font-semibold tracking-tight text-ink transition-opacity duration-fast ease-out hover:opacity-70"
        >
          monbail
        </Link>

        <nav className="hidden items-center gap-7 lg:flex">
          {PUBLIC_LINKS.map((l) => (
            <NavLink key={l.href} {...l} active={isActive(l.href)} />
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {status === 'loading' && <span className="text-sm text-faint">…</span>}

          {status === 'anonymous' && (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/connexion"
                className="rounded-full px-3.5 py-2 text-sm text-muted transition-colors duration-fast ease-out hover:text-ink"
              >
                Se connecter
              </Link>
              <Link
                href="/inscription"
                className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-surface shadow-sm transition-[transform,box-shadow] duration-fast ease-out hover:-translate-y-px hover:shadow-md"
              >
                Créer un compte
              </Link>
            </div>
          )}

          {status === 'authenticated' && user && (
            <div className="hidden items-center gap-1 lg:flex">
              <IconLink
                href="/compte/messages"
                label="Messages"
                count={messagesNonLus}
                icon={<MessageSquare className="h-[18px] w-[18px]" />}
              />
              <IconLink
                href="/notifications"
                label="Notifications"
                count={notifs?.nonLues ?? 0}
                icon={<Bell className="h-[18px] w-[18px]" />}
              />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="ml-1 flex items-center gap-2 rounded-full py-1.5 pl-2 pr-1 text-sm text-ink transition-colors duration-fast ease-out hover:bg-ink/[0.04]"
                  >
                    <span className="font-medium">{user.fullName.split(' ')[0]}</span>
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-xs font-semibold text-surface">
                      {user.fullName.slice(0, 1).toUpperCase()}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <div className="px-2.5 py-2">
                    <p className="text-[13px] font-medium text-ink">{user.fullName}</p>
                    <div className="mt-1">
                      <Badge tone={KYC_TONE[user.kycStatus]}>{KYC_LABEL[user.kycStatus]}</Badge>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  {links.map((l) => (
                    <DropdownMenuItem key={l.href} asChild>
                      <Link href={l.href}>{l.label}</Link>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={onLogout}
                    className="text-critical data-[highlighted]:bg-critical-wash"
                  >
                    <LogOut className="h-4 w-4" />
                    Déconnexion
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          {/* Menu mobile */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Ouvrir le menu"
                className="grid h-10 w-10 place-items-center rounded-full text-ink transition-colors duration-fast ease-out hover:bg-ink/[0.05] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
            </SheetTrigger>
            <SheetContent title="Menu" side="right">
              <nav className="flex flex-col gap-1 overflow-y-auto">
                {PUBLIC_LINKS.map((l) => (
                  <SheetClose asChild key={l.href}>
                    <Link
                      href={l.href}
                      className={cn(
                        'rounded-sm px-3 py-2.5 text-[15px] transition-colors duration-fast ease-out',
                        isActive(l.href) ? 'bg-ink/[0.05] text-ink' : 'text-muted hover:text-ink',
                      )}
                    >
                      {l.label}
                    </Link>
                  </SheetClose>
                ))}

                {status === 'authenticated' && user && (
                  <>
                    <div className="my-2 h-px bg-ink/[0.07]" />
                    <div className="flex items-center justify-between px-3 py-1">
                      <span className="text-[13px] font-medium text-ink">{user.fullName}</span>
                      <Badge tone={KYC_TONE[user.kycStatus]}>{KYC_LABEL[user.kycStatus]}</Badge>
                    </div>
                    <SheetClose asChild>
                      <Link
                        href="/compte/messages"
                        className="flex items-center justify-between rounded-sm px-3 py-2.5 text-[15px] text-muted hover:text-ink"
                      >
                        Messages
                        {messagesNonLus > 0 && <Count n={messagesNonLus} />}
                      </Link>
                    </SheetClose>
                    <SheetClose asChild>
                      <Link
                        href="/notifications"
                        className="flex items-center justify-between rounded-sm px-3 py-2.5 text-[15px] text-muted hover:text-ink"
                      >
                        Notifications
                        {(notifs?.nonLues ?? 0) > 0 && <Count n={notifs!.nonLues} />}
                      </Link>
                    </SheetClose>
                    {links.map((l) => (
                      <SheetClose asChild key={l.href}>
                        <Link
                          href={l.href}
                          className="rounded-sm px-3 py-2.5 text-[15px] text-muted hover:text-ink"
                        >
                          {l.label}
                        </Link>
                      </SheetClose>
                    ))}
                    <button
                      type="button"
                      onClick={onLogout}
                      className="mt-1 flex items-center gap-2 rounded-sm px-3 py-2.5 text-left text-[15px] text-critical"
                    >
                      <LogOut className="h-4 w-4" />
                      Déconnexion
                    </button>
                  </>
                )}

                {status === 'anonymous' && (
                  <>
                    <div className="my-2 h-px bg-ink/[0.07]" />
                    <SheetClose asChild>
                      <Link
                        href="/connexion"
                        className="rounded-sm px-3 py-2.5 text-[15px] text-muted hover:text-ink"
                      >
                        Se connecter
                      </Link>
                    </SheetClose>
                    <SheetClose asChild>
                      <Link
                        href="/inscription"
                        className="mt-1 rounded-full bg-ink px-4 py-2.5 text-center text-[15px] font-medium text-surface"
                      >
                        Créer un compte
                      </Link>
                    </SheetClose>
                  </>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-semibold text-white">
      {n > 99 ? '99+' : n}
    </span>
  );
}

function IconLink({
  href,
  label,
  count,
  icon,
}: {
  href: string;
  label: string;
  count: number;
  icon: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={count > 0 ? `${label} (${count} non lus)` : label}
      className="relative grid h-10 w-10 place-items-center rounded-full text-muted transition-colors duration-fast ease-out hover:bg-ink/[0.04] hover:text-ink"
    >
      {icon}
      {count > 0 && (
        <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-0.5 text-[10px] font-semibold text-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
