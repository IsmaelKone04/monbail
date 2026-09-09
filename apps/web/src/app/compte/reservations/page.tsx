'use client';

import Link from 'next/link';
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyReservations } from '@/lib/queries';
import {
  RESERVATION_STATUS_LABEL,
  RESERVATION_STATUS_TONE,
  formatDate,
  formatXOF,
} from '@/lib/labels';

function ReservationsContent() {
  const { data, isLoading, error } = useMyReservations();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Votre compte"
        title="Mes réservations"
        description="Séjours courte durée. Le paiement est conservé par monbail et versé à l’hôte 24 h après votre arrivée. Aucune caution."
      />

      {error && <Alert tone="error">Impossible de charger vos réservations pour le moment.</Alert>}

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}

      {!isLoading && (data?.length ?? 0) === 0 && (
        <EmptyState
          title="Aucune réservation"
          action={
            <Link href="/annonces" className="text-sm font-medium text-brand hover:underline">
              Parcourir les annonces →
            </Link>
          }
        >
          Depuis une annonce « meublé courte durée », choisissez vos dates et cliquez « Demander à
          réserver ».
        </EmptyState>
      )}

      <div className="space-y-2">
        {data?.map((r) => (
          <Link key={r.id} href={`/compte/reservations/${r.id}`} className="block">
            <Card interactive>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">
                    {r.role === 'VOYAGEUR' ? 'Je réserve' : 'Je loue'} — {r.listingTitre}
                  </p>
                  <p className="text-xs text-faint">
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
      </div>
    </div>
  );
}

export default function ReservationsPage() {
  return (
    <RequireAuth>
      <ReservationsContent />
    </RequireAuth>
  );
}
