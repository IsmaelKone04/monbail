'use client';

import Link from 'next/link';
import { Badge, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyTickets } from '@/lib/queries';
import {
  SUPPORT_CATEGORY_LABEL,
  SUPPORT_STATUS_LABEL,
  SUPPORT_STATUS_TONE,
  formatDate,
} from '@/lib/labels';

function Content() {
  const { data, isLoading } = useMyTickets();
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Mes demandes de support</h1>
        <Link
          href="/aide/contact"
          className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          Nouveau ticket
        </Link>
      </div>

      {!isLoading && (data?.length ?? 0) === 0 && (
        <Card>
          <p className="text-sm text-slate-600">Vous n’avez aucun ticket ouvert.</p>
        </Card>
      )}

      <div className="space-y-2">
        {data?.map((t) => (
          <Link key={t.id} href={`/compte/support/${t.id}`}>
            <Card className="transition hover:border-brand">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{t.sujet}</p>
                  <p className="text-xs text-slate-500">
                    {t.reference} · {SUPPORT_CATEGORY_LABEL[t.categorie]} · {formatDate(t.createdAt)}
                  </p>
                </div>
                <Badge tone={SUPPORT_STATUS_TONE[t.status]}>{SUPPORT_STATUS_LABEL[t.status]}</Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}

export default function MySupportPage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
