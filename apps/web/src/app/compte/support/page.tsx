'use client';

import Link from 'next/link';
import { Badge, Button, Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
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
    <div className="space-y-5">
      <PageHeader
        eyebrow="Votre compte"
        title="Mes demandes de support"
        actions={
          <Button asChild variant="brand" size="sm">
            <Link href="/aide/contact">Nouveau ticket</Link>
          </Button>
        }
      />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {!isLoading && (data?.length ?? 0) === 0 && (
        <EmptyState title="Aucun ticket ouvert">
          Une question, un incident ? Ouvrez un ticket depuis le centre d’aide.
        </EmptyState>
      )}

      <div className="space-y-2">
        {data?.map((t) => (
          <Link key={t.id} href={`/compte/support/${t.id}`} className="block">
            <Card interactive>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">{t.sujet}</p>
                  <p className="text-xs text-faint">
                    {t.reference} · {SUPPORT_CATEGORY_LABEL[t.categorie]} · {formatDate(t.createdAt)}
                  </p>
                </div>
                <Badge tone={SUPPORT_STATUS_TONE[t.status]}>{SUPPORT_STATUS_LABEL[t.status]}</Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function MySupportPage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
