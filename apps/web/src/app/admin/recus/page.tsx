'use client';

import Link from 'next/link';
import { RequireAuth } from '@/components/require-auth';
import { Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { useAdminReceipts } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { formatDate, formatXOF } from '@/lib/labels';

function Content() {
  const { user } = useSession();
  const { data, isLoading } = useAdminReceipts(user?.role === 'ADMIN');
  const total = (data ?? []).reduce((s, r) => s + r.montantTTC, 0);

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Administration" title="Reçus" />

      <Card className="flex items-center justify-between">
        <span className="text-sm text-muted">{data?.length ?? 0} reçu(s)</span>
        <span className="tabular font-semibold text-ink-strong">
          Total encaissé : {formatXOF(total)}
        </span>
      </Card>

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <EmptyState title="Aucun reçu émis pour le moment" />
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

export default function AdminReceiptsPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
