'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import type { UserRole } from '@monbail/domain';
import { useSession } from '@/lib/session';
import { Spinner } from '@/components/ui/spinner';

/**
 * Enveloppe une page réservée : redirige vers /connexion si non authentifié,
 * vers l'accueil si le rôle ne correspond pas.
 */
export function RequireAuth({
  children,
  roles,
}: {
  children: ReactNode;
  roles?: UserRole[];
}) {
  const { status, user } = useSession();
  const router = useRouter();

  const roleOk = !roles || (user != null && roles.includes(user.role));

  useEffect(() => {
    if (status === 'anonymous') {
      router.replace(`/connexion?suite=${encodeURIComponent(window.location.pathname)}`);
    } else if (status === 'authenticated' && !roleOk) {
      router.replace('/');
    }
  }, [status, roleOk, router]);

  if (status !== 'authenticated' || !roleOk) {
    return (
      <div className="grid place-items-center py-32">
        <Spinner />
      </div>
    );
  }
  return <>{children}</>;
}
