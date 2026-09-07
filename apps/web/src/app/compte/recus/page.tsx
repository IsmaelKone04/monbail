'use client';

import Link from 'next/link';
import { Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyReceipts } from '@/lib/queries';
import { formatDate, formatXOF } from '@/lib/labels';

function Content() {
  const { data, isLoading } = useMyReceipts();
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-8">
      <h1 className="text-2xl font-bold">Mes reçus</h1>
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <Card>
          <p className="text-sm text-slate-600">Aucun reçu pour le moment.</p>
        </Card>
      )}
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

export default function ReceiptsPage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
