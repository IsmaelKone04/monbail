'use client';

import Link from 'next/link';
import { AdminNav } from '@/components/admin-nav';
import { RequireAuth } from '@/components/require-auth';
import { Card } from '@/components/ui';
import { useAdminReceipts } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { formatDate, formatXOF } from '@/lib/labels';

function Content() {
  const { user } = useSession();
  const { data, isLoading } = useAdminReceipts(user?.role === 'ADMIN');
  const total = (data ?? []).reduce((s, r) => s + r.montantTTC, 0);

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-5 py-6">
      <h1 className="text-2xl font-bold">Administration</h1>
      <AdminNav />

      <Card className="flex items-center justify-between">
        <span className="text-sm text-slate-600">{data?.length ?? 0} reçu(s)</span>
        <span className="font-bold text-brand-dark">Total encaissé : {formatXOF(total)}</span>
      </Card>

      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      <div className="space-y-2">
        {data?.map((r) => (
          <Link key={r.id} href={`/compte/recus/${r.id}`}>
            <Card className="flex items-center justify-between transition hover:border-brand">
              <div>
                <p className="font-semibold">{r.numero}</p>
                <p className="text-xs text-slate-500">
                  {r.typeLibelle} · {formatDate(r.emisLe)}
                </p>
              </div>
              <span className="font-bold text-brand-dark">{formatXOF(r.montantTTC)}</span>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}

export default function AdminReceiptsPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <Content />
    </RequireAuth>
  );
}
