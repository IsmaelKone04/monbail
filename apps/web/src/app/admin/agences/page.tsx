'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrganisationView } from '@monbail/domain';
import { AdminNav } from '@/components/admin-nav';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, Field, Input } from '@/components/ui';
import { useOrgPending } from '@/lib/queries';
import { DOC_LABEL, formatDate } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

function Review({ id, onDone }: { id: string; onDone: () => void }) {
  const { authFetch } = useSession();
  const queryClient = useQueryClient();
  const { data: org, isLoading } = useQuery({
    queryKey: ['admin', 'org', id],
    queryFn: () => authFetch<OrganisationView>(`/organisations/${id}`),
  });
  const [motif, setMotif] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'AGREEE' | 'REJETEE' | null>(null);

  async function decide(decision: 'AGREEE' | 'REJETEE'): Promise<void> {
    setError(null);
    if (decision === 'REJETEE' && motif.trim().length < 3) {
      setError('Indiquez un motif de rejet.');
      return;
    }
    setBusy(decision);
    try {
      await authFetch(`/organisations/${id}/decisions`, {
        method: 'POST',
        body: JSON.stringify({ decision, motif: motif.trim() || undefined }),
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'org', 'pending'] });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Décision impossible');
    } finally {
      setBusy(null);
    }
  }

  if (isLoading || !org) return <Card>Chargement…</Card>;

  return (
    <Card className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-500">RCCM</dt>
          <dd className="font-medium">{org.rccm}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">Agrément</dt>
          <dd className="font-medium">{org.numeroAgrement}</dd>
        </div>
      </dl>
      <ul className="divide-y text-sm">
        {org.documents.map((doc) => (
          <li key={doc.id} className="flex items-center justify-between py-2">
            <span>{DOC_LABEL[doc.type] ?? doc.type}</span>
            {doc.viewUrl ? (
              <a
                href={doc.viewUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-brand hover:underline"
              >
                Ouvrir
              </a>
            ) : (
              <Badge tone="danger">indisponible</Badge>
            )}
          </li>
        ))}
      </ul>
      <Field label="Motif (obligatoire en cas de rejet)">
        <Input value={motif} onChange={(e) => setMotif(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <Button onClick={() => decide('AGREEE')} loading={busy === 'AGREEE'}>
          Accorder l’agrément
        </Button>
        <Button variant="danger" onClick={() => decide('REJETEE')} loading={busy === 'REJETEE'}>
          Refuser
        </Button>
        <Button variant="ghost" type="button" onClick={onDone}>
          Fermer
        </Button>
      </div>
    </Card>
  );
}

function AdminAgencesInner() {
  const { data: rows, isLoading, error } = useOrgPending(true);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <h1 className="text-2xl font-bold">Administration</h1>
      <AdminNav />

      {isLoading && <p className="text-sm text-slate-500">Chargement…</p>}
      {error && <Alert tone="error">Chargement impossible.</Alert>}
      {rows && rows.length === 0 && <Alert tone="success">Aucune demande d’agrément en attente.</Alert>}

      {rows && rows.length > 0 && (
        <ul className="divide-y rounded-xl border border-slate-200 bg-white">
          {rows.map((row) => (
            <li key={row.id} className="px-4 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{row.raisonSociale}</p>
                  <p className="text-xs text-slate-500">
                    {row.ownerName} · RCCM {row.rccm} · déposé le {formatDate(row.submittedAt)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => setSelected(selected === row.id ? null : row.id)}
                >
                  {selected === row.id ? 'Masquer' : 'Examiner'}
                </Button>
              </div>
              {selected === row.id && (
                <div className="mt-3">
                  <Review id={row.id} onDone={() => setSelected(null)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default function AdminAgencesPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <AdminAgencesInner />
    </RequireAuth>
  );
}
