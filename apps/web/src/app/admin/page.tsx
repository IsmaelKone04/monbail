'use client';

import Link from 'next/link';
import { RequireAuth } from '@/components/require-auth';
import { Alert, PageHeader, Spinner, Stat } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useModerationDashboard } from '@/lib/queries';
import { useSession } from '@/lib/session';

function Tuile({
  label,
  value,
  href,
  alerte,
}: {
  label: string;
  value: number | string;
  href: string;
  alerte?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group bg-surface p-5 transition-colors duration-fast ease-out',
        alerte ? 'hover:bg-critical-wash/60' : 'hover:bg-brand-light/50',
      )}
    >
      <Stat
        label={label}
        value={<span className={alerte ? 'text-critical' : undefined}>{value}</span>}
      />
    </Link>
  );
}

function Content() {
  const { user } = useSession();
  const { data, isLoading, error } = useModerationDashboard(user?.role === 'ADMIN');

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Administration" title="Tableau de bord" />

      {error && <Alert tone="error">Tableau de bord indisponible.</Alert>}
      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}

      {data && (
        <div className="grid gap-px overflow-hidden rounded-lg bg-ink/[0.06] ring-1 ring-inset ring-ink/[0.06] sm:grid-cols-2 lg:grid-cols-3">
          <Tuile label="Vérifications KYC en attente" value={data.kycEnAttente} href="/admin/kyc" />
          <Tuile
            label="Agréments d’agence en attente"
            value={data.agencesEnAttente}
            href="/admin/agences"
          />
          <Tuile label="Annonces à modérer" value={data.annoncesAModerer} href="/admin/annonces" />
          <Tuile
            label="Signalements ouverts"
            value={data.signalementsOuverts}
            href="/admin/annonces"
            alerte={data.signalementsOuverts > 0}
          />
          <Tuile
            label="Litiges en cours"
            value={data.litigesOuverts}
            href="/admin/sequestres"
            alerte={data.litigesOuverts > 0}
          />
          <Tuile
            label="Tickets de support ouverts"
            value={data.ticketsOuverts}
            href="/admin/support"
          />
          <Tuile
            label="Tickets urgents"
            value={data.ticketsUrgents}
            href="/admin/support?status=OUVERT"
            alerte={data.ticketsUrgents > 0}
          />
          <Tuile
            label="Transactions en revue"
            value={data.transactionsEnRevue}
            href="/admin/sequestres"
            alerte={data.transactionsEnRevue > 0}
          />
          <Tuile
            label="Grand livre"
            value={data.grandLivreEquilibre ? 'Équilibré' : 'ANOMALIE'}
            href="/admin/sequestres"
            alerte={!data.grandLivreEquilibre}
          />
        </div>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
