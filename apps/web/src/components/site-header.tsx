'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/session';
import { Badge } from '@/components/ui';
import { KYC_LABEL, KYC_TONE } from '@/lib/labels';

export function SiteHeader() {
  const { status, user, logout } = useSession();
  const router = useRouter();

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
              {user.role === 'ADMIN' && (
                <Link href="/admin/kyc" className="font-medium text-slate-600 hover:text-brand">
                  Administration
                </Link>
              )}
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
