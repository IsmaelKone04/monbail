'use client';

import Link from 'next/link';
import { AdminNav } from '@/components/admin-nav';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Card } from '@/components/ui';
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
    <Link href={href}>
      <Card
        className={
          alerte
            ? 'border-red-300 transition hover:border-red-400'
            : 'transition hover:border-brand'
        }
      >
        <p className={alerte ? 'text-2xl font-bold text-red-600' : 'text-2xl font-bold text-brand'}>
          {value}
        </p>
        <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      </Card>
    </Link>
  );
}

function Content() {
  const { user } = useSession();
  const { data, isLoading, error } = useModerationDashboard(user?.role === 'ADMIN');

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-5 py-6">
      <h1 className="text-2xl font-bold">Administration</h1>
      <AdminNav />

      {error && <Alert tone="error">Tableau de bord indisponible.</Alert>}
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Tuile label="Vérifications KYC en attente" value={data.kycEnAttente} href="/admin/kyc" />
          <Tuile
            label="Agréments d’agence en attente"
            value={data.agencesEnAttente}
            href="/admin/agences"
          />
          <Tuile
            label="Annonces à modérer"
            value={data.annoncesAModerer}
            href="/admin/annonces"
          />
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
    </main>
  );
}

export default function AdminDashboardPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
