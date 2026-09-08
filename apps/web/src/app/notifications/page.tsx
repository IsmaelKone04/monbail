'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { InAppNotification } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button, Container, PageHeader } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useNotifications } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { formatDate, notificationTexte } from '@/lib/labels';

function Item({ n, onRead }: { n: InAppNotification; onRead: (id: string) => void }) {
  const { titre, texte } = notificationTexte(n.template, n.payload);
  return (
    <li
      className={cn(
        'rounded-lg p-4 ring-1 ring-inset transition-colors',
        n.lu ? 'bg-surface ring-ink/[0.06]' : 'bg-brand-light ring-brand/15',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium tracking-tight text-ink">{titre}</p>
          {texte && <p className="mt-0.5 text-sm text-muted">{texte}</p>}
          <p className="mt-1 text-xs text-faint">{formatDate(n.creeLe)}</p>
        </div>
        {!n.lu && (
          <button
            type="button"
            onClick={() => onRead(n.id)}
            className="shrink-0 text-xs font-medium text-brand hover:underline"
          >
            Marquer lu
          </button>
        )}
      </div>
    </li>
  );
}

function Inner() {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data, isLoading, error } = useNotifications();

  const refresh = (): void => {
    void qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  async function markOne(id: string): Promise<void> {
    await authFetch(`/notifications/${id}/lu`, { method: 'POST' });
    refresh();
  }

  async function markAll(): Promise<void> {
    await authFetch('/notifications/tout-lu', { method: 'POST' });
    refresh();
  }

  return (
    <main className="py-10 sm:py-14">
      <Container size="narrow">
        <PageHeader
          eyebrow="Votre compte"
          title="Notifications"
          actions={
            data && data.nonLues > 0 ? (
              <Button variant="ghost" size="sm" type="button" onClick={markAll}>
                Tout marquer lu ({data.nonLues})
              </Button>
            ) : undefined
          }
        />

        <div className="mt-8">
          {isLoading && <p className="text-sm text-faint">Chargement…</p>}
          {error && <Alert tone="error">Impossible de charger vos notifications.</Alert>}
          {data && data.items.length === 0 && (
            <Alert tone="info">Aucune notification pour l’instant.</Alert>
          )}
          {data && data.items.length > 0 && (
            <ul className="space-y-3">
              {data.items.map((n) => (
                <Item key={n.id} n={n} onRead={markOne} />
              ))}
            </ul>
          )}
        </div>
      </Container>
    </main>
  );
}

export default function NotificationsPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
