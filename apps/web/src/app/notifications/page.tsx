'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { InAppNotification } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Button } from '@/components/ui';
import { useNotifications } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { formatDate, notificationTexte } from '@/lib/labels';

function Item({ n, onRead }: { n: InAppNotification; onRead: (id: string) => void }) {
  const { titre, texte } = notificationTexte(n.template, n.payload);
  return (
    <li
      className={`rounded-lg border p-4 ${
        n.lu ? 'border-slate-200 bg-white' : 'border-brand/30 bg-brand-light/40'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-800">{titre}</p>
          {texte && <p className="mt-0.5 text-sm text-slate-600">{texte}</p>}
          <p className="mt-1 text-xs text-slate-400">{formatDate(n.creeLe)}</p>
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
    <main className="mx-auto max-w-2xl px-5 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Notifications</h1>
        {data && data.nonLues > 0 && (
          <Button variant="ghost" type="button" onClick={markAll}>
            Tout marquer lu ({data.nonLues})
          </Button>
        )}
      </div>

      {isLoading && <p className="mt-6 text-sm text-slate-500">Chargement…</p>}
      {error && <Alert tone="error">Impossible de charger vos notifications.</Alert>}
      {data && data.items.length === 0 && (
        <Alert tone="info">Aucune notification pour l’instant.</Alert>
      )}
      {data && data.items.length > 0 && (
        <ul className="mt-6 space-y-3">
          {data.items.map((n) => (
            <Item key={n.id} n={n} onRead={markOne} />
          ))}
        </ul>
      )}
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
