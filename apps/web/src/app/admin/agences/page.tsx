'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrganisationView } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Spinner,
} from '@/components/ui';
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

  if (isLoading || !org) {
    return (
      <Card>
        <p className="text-sm text-faint">Chargement…</p>
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted">RCCM</dt>
          <dd className="font-medium text-ink">{org.rccm}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Agrément</dt>
          <dd className="font-medium text-ink">{org.numeroAgrement}</dd>
        </div>
      </dl>
      <ul className="text-sm">
        {org.documents.map((doc) => (
          <li
            key={doc.id}
            className="flex items-center justify-between border-b border-ink/[0.05] py-2 last:border-0"
          >
            <span className="text-muted">{DOC_LABEL[doc.type] ?? doc.type}</span>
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
      <div className="flex flex-wrap gap-2">
        <Button variant="brand" onClick={() => decide('AGREEE')} loading={busy === 'AGREEE'}>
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
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title={`Agréments d’agences${rows?.length ? ` · ${rows.length}` : ''}`}
      />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {error && <Alert tone="error">Chargement impossible.</Alert>}
      {rows && rows.length === 0 && (
        <EmptyState title="Aucune demande d’agrément en attente">
          Les dossiers déposés par les agences immobilières apparaîtront ici.
        </EmptyState>
      )}

      {rows && rows.length > 0 && (
        <ul className="overflow-hidden rounded-lg bg-surface ring-1 ring-inset ring-ink/[0.06]">
          {rows.map((row) => (
            <li key={row.id} className="border-b border-ink/[0.05] px-4 py-3 last:border-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">{row.raisonSociale}</p>
                  <p className="text-xs text-faint">
                    {row.ownerName} · RCCM {row.rccm} · déposé le {formatDate(row.submittedAt)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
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
    </div>
  );
}

export default function AdminAgencesPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <AdminAgencesInner />
    </RequireAuth>
  );
}
