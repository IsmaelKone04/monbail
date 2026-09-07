'use client';

import Link from 'next/link';
import { Badge, Card } from '@/components/ui';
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
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Mes demandes de service</h1>
        <Link
          href="/services"
          className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Nouvelle demande
        </Link>
      </div>

      {!isLoading && (data?.length ?? 0) === 0 && (
        <Card>
          <p className="text-sm text-slate-600">
            Vous n’avez aucune demande. Besoin d’un déménagement ou d’un ménage pour votre
            emménagement ?{' '}
            <Link href="/services" className="font-medium text-brand hover:underline">
              Estimez votre prestation
            </Link>
            .
          </p>
        </Card>
      )}

      <div className="space-y-2">
        {data?.map((r) => (
          <Link key={r.id} href={`/compte/services/${r.id}`}>
            <Card className="transition hover:border-brand">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {SERVICE_TYPE_LABEL[r.type]} · {r.reference}
                  </p>
                  <p className="text-xs text-slate-500">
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
    </main>
  );
}

export default function MyServicesPage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
