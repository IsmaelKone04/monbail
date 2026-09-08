'use client';

import Link from 'next/link';
import { Alert, Badge, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyReservations } from '@/lib/queries';
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_TONE, formatDate, formatXOF } from '@/lib/labels';

function ReservationsContent() {
  const { data, isLoading, error } = useMyReservations();

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold">Mes réservations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Séjours courte durée. Le paiement est conservé par monbail et versé à l’hôte 24 h après
          votre arrivée. Aucune caution.
        </p>
      </div>

      {error && <Alert tone="error">Impossible de charger vos réservations pour le moment.</Alert>}

      {!isLoading && (data?.length ?? 0) === 0 && (
        <Card>
          <p className="text-sm text-slate-600">
            Vous n’avez aucune réservation. Depuis une annonce «&nbsp;meublé courte durée&nbsp;»,
            choisissez vos dates et cliquez «&nbsp;Demander à réserver&nbsp;».
          </p>
          <Link href="/annonces" className="mt-3 inline-block text-sm text-brand hover:underline">
            Parcourir les annonces →
          </Link>
        </Card>
      )}

      {data?.map((r) => (
        <Link key={r.id} href={`/compte/reservations/${r.id}`}>
          <Card className="transition hover:border-brand">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {r.role === 'VOYAGEUR' ? 'Je réserve' : 'Je loue'} — {r.listingTitre}
                </p>
                <p className="text-xs text-slate-500">
                  {formatDate(r.dateArrivee)} → {formatDate(r.dateDepart)} · {r.nbNuits} nuit(s) ·{' '}
                  {formatXOF(r.montantSejour)}
                </p>
              </div>
              <Badge tone={RESERVATION_STATUS_TONE[r.status]}>
                {RESERVATION_STATUS_LABEL[r.status]}
              </Badge>
            </div>
          </Card>
        </Link>
      ))}
    </main>
  );
}

export default function ReservationsPage() {
  return (
    <RequireAuth>
      <ReservationsContent />
    </RequireAuth>
  );
}
