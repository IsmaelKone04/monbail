'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/session';
import { Badge } from '@/components/ui';
import { useConversations, useNotifications } from '@/lib/queries';
import { KYC_LABEL, KYC_TONE } from '@/lib/labels';

export function SiteHeader() {
  const { status, user, logout } = useSession();
  const router = useRouter();
  const { data: notifs } = useNotifications();
  const { data: conversations } = useConversations();
  const messagesNonLus = (conversations ?? []).reduce((sum, c) => sum + c.nonLus, 0);

  async function onLogout(): Promise<void> {
    await logout();
    router.push('/');
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
        <Link href="/" className="text-lg font-bold text-brand">
          monbail
        </Link>

        <nav className="flex items-center gap-3 text-sm">
          <Link href="/annonces" className="font-medium text-slate-600 hover:text-brand">
            Annonces
          </Link>
          <Link href="/assistant-budget" className="font-medium text-slate-600 hover:text-brand">
            Assistant budget
          </Link>
          <Link href="/barometre" className="font-medium text-slate-600 hover:text-brand">
            Baromètre
          </Link>
          <Link href="/services" className="font-medium text-slate-600 hover:text-brand">
            Services
          </Link>
          <Link href="/tarifs" className="font-medium text-slate-600 hover:text-brand">
            Tarifs
          </Link>
          <Link href="/aide" className="font-medium text-slate-600 hover:text-brand">
            Aide
          </Link>

          {status === 'loading' && <span className="text-slate-400">…</span>}

          {status === 'anonymous' && (
            <>
              <Link href="/connexion" className="font-medium text-slate-600 hover:text-brand">
                Se connecter
              </Link>
              <Link
                href="/inscription"
                className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-dark"
              >
                Créer un compte
              </Link>
            </>
          )}

          {status === 'authenticated' && user && (
            <>
              {(user.role === 'PROPRIETAIRE' || user.role === 'GESTIONNAIRE') && (
                <Link
                  href="/compte/annonces"
                  className="font-medium text-slate-600 hover:text-brand"
                >
                  Mes annonces
                </Link>
              )}
              <Link
                href="/compte/recherches"
                className="font-medium text-slate-600 hover:text-brand"
              >
                Mes recherches
              </Link>
              <Link
                href="/compte/sequestres"
                className="font-medium text-slate-600 hover:text-brand"
              >
                Mes séquestres
              </Link>
              <Link
                href="/compte/reservations"
                className="font-medium text-slate-600 hover:text-brand"
              >
                Mes réservations
              </Link>
              <Link
                href="/compte/messages"
                className="relative font-medium text-slate-600 hover:text-brand"
              >
                Messages
                {messagesNonLus > 0 && (
                  <span className="ml-1 inline-flex min-w-[1.25rem] justify-center rounded-full bg-brand px-1 text-xs font-semibold text-white">
                    {messagesNonLus}
                  </span>
                )}
              </Link>
              {user.role === 'ADMIN' && (
                <Link href="/admin" className="font-medium text-slate-600 hover:text-brand">
                  Administration
                </Link>
              )}
              <Link
                href="/notifications"
                className="relative font-medium text-slate-600 hover:text-brand"
                aria-label="Notifications"
              >
                Notifications
                {notifs && notifs.nonLues > 0 && (
                  <span className="ml-1 inline-flex min-w-[1.25rem] justify-center rounded-full bg-brand px-1 text-xs font-semibold text-white">
                    {notifs.nonLues}
                  </span>
                )}
              </Link>
              <Link
                href="/compte"
                className="flex items-center gap-2 font-medium text-slate-700 hover:text-brand"
              >
                {user.fullName.split(' ')[0]}
                <Badge tone={KYC_TONE[user.kycStatus]}>{KYC_LABEL[user.kycStatus]}</Badge>
              </Link>
              <button
                onClick={onLogout}
                className="text-slate-500 hover:text-red-600"
                type="button"
              >
                Déconnexion
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
