'use client';

import Link from 'next/link';
import { RequireAuth } from '@/components/require-auth';
import { Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { useMyReceipts } from '@/lib/queries';
import { formatDate, formatXOF } from '@/lib/labels';

function Content() {
  const { data, isLoading } = useMyReceipts();
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Votre compte" title="Mes reçus" />
      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <EmptyState title="Aucun reçu pour le moment">
          Vos reçus sont générés automatiquement à chaque paiement (séquestre, mise en avant, pack…).
        </EmptyState>
      )}
      <div className="space-y-2">
        {data?.map((r) => (
          <Link key={r.id} href={`/compte/recus/${r.id}`} className="block">
            <Card interactive className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-ink">{r.numero}</p>
                <p className="text-xs text-faint">
                  {r.typeLibelle} · {formatDate(r.emisLe)}
                </p>
              </div>
              <span className="tabular font-semibold text-ink-strong">
                {formatXOF(r.montantTTC)}
              </span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function ReceiptsPage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
