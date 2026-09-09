'use client';

import Link from 'next/link';
import { Badge, Button, Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyServiceRequests } from '@/lib/queries';
import {
  SERVICE_REQUEST_STATUS_LABEL,
  SERVICE_REQUEST_STATUS_TONE,
  SERVICE_TYPE_LABEL,
  formatDate,
  formatXOF,
} from '@/lib/labels';

function Content() {
  const { data, isLoading } = useMyServiceRequests();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Votre compte"
        title="Mes demandes de service"
        actions={
          <Button asChild variant="brand" size="sm">
            <Link href="/services">Nouvelle demande</Link>
          </Button>
        }
      />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <EmptyState
          title="Aucune demande"
          action={
            <Button asChild variant="brand" size="sm">
              <Link href="/services">Estimer une prestation</Link>
            </Button>
          }
        >
          Besoin d’un déménagement ou d’un ménage pour votre emménagement ? Estimez votre prestation
          en quelques secondes.
        </EmptyState>
      )}

      <div className="space-y-2">
        {data?.map((r) => (
          <Link key={r.id} href={`/compte/services/${r.id}`} className="block">
            <Card interactive>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">
                    {SERVICE_TYPE_LABEL[r.type]} · {r.reference}
                  </p>
                  <p className="text-xs text-faint">
                    {formatDate(r.createdAt)} ·{' '}
                    {r.montantDevis != null
                      ? `devis ${formatXOF(r.montantDevis)}`
                      : `estimation ${formatXOF(r.montantEstime)}`}
                    {r.dateProgrammee ? ` · intervention le ${formatDate(r.dateProgrammee)}` : ''}
                  </p>
                </div>
                <Badge tone={SERVICE_REQUEST_STATUS_TONE[r.status]}>
                  {SERVICE_REQUEST_STATUS_LABEL[r.status]}
                </Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function MyServicesPage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
