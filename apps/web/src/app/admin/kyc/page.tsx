'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { KycDossier } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardTitle,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Spinner,
} from '@/components/ui';
import { useKycPending } from '@/lib/queries';
import { DOC_LABEL, formatDate } from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

function Review({ userId, onDone }: { userId: string; onDone: () => void }) {
  const { authFetch } = useSession();
  const queryClient = useQueryClient();
  const { data: dossier, isLoading } = useQuery({
    queryKey: ['admin', 'kyc', userId],
    queryFn: () => authFetch<KycDossier>(`/kyc/${userId}`),
  });
  const [motif, setMotif] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'VERIFIE' | 'REJETE' | null>(null);

  async function decide(decision: 'VERIFIE' | 'REJETE'): Promise<void> {
    setError(null);
    if (decision === 'REJETE' && motif.trim().length < 3) {
      setError('Indiquez un motif de rejet.');
      return;
    }
    setBusy(decision);
    try {
      await authFetch('/kyc/decisions', {
        method: 'POST',
        body: JSON.stringify({ userId, decision, motif: motif.trim() || undefined }),
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'kyc', 'pending'] });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Décision impossible');
    } finally {
      setBusy(null);
    }
  }

  if (isLoading || !dossier) {
    return (
      <Card>
        <p className="text-sm text-faint">Chargement du dossier…</p>
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <CardTitle>Pièces</CardTitle>
        <ul className="mt-2 text-sm">
          {dossier.documents.map((doc) => (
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
                  Ouvrir la pièce
                </a>
              ) : (
                <Badge tone="danger">indisponible</Badge>
              )}
            </li>
          ))}
        </ul>
      </div>

      {dossier.mobileMoney && (
        <div className="rounded-sm bg-sunken p-3 text-sm">
          <p className="font-medium text-ink">Compte Mobile Money déclaré</p>
          <p className="text-muted">
            {dossier.mobileMoney.operator} · {dossier.mobileMoney.phone} ·{' '}
            {dossier.mobileMoney.accountName}
          </p>
          <p className="mt-1 text-xs text-faint">
            Vérifiez que le nom du compte correspond à la CNI.
          </p>
        </div>
      )}

      <Field label="Motif (obligatoire en cas de rejet)">
        <Input
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Selfie flou, nom Mobile Money différent de la CNI…"
        />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button variant="brand" onClick={() => decide('VERIFIE')} loading={busy === 'VERIFIE'}>
          Valider l’identité
        </Button>
        <Button variant="danger" onClick={() => decide('REJETE')} loading={busy === 'REJETE'}>
          Rejeter
        </Button>
        <Button variant="ghost" onClick={onDone} type="button">
          Fermer
        </Button>
      </div>
    </Card>
  );
}

function AdminKycInner() {
  const { data: rows, isLoading, error } = useKycPending(true);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title={`Vérifications KYC${rows?.length ? ` · ${rows.length}` : ''}`}
      />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {error && <Alert tone="error">Chargement impossible.</Alert>}

      {rows && rows.length === 0 && (
        <EmptyState title="Aucun dossier KYC en attente">
          Les nouvelles demandes de vérification d’identité apparaîtront ici.
        </EmptyState>
      )}

      {rows && rows.length > 0 && (
        <ul className="overflow-hidden rounded-lg bg-surface ring-1 ring-inset ring-ink/[0.06]">
          {rows.map((row) => (
            <li key={row.userId} className="border-b border-ink/[0.05] px-4 py-3 last:border-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">{row.fullName}</p>
                  <p className="text-xs text-faint">
                    {row.phone} · soumis le {formatDate(row.submittedAt)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelected(selected === row.userId ? null : row.userId)}
                >
                  {selected === row.userId ? 'Masquer' : 'Examiner'}
                </Button>
              </div>
              {selected === row.userId && (
                <div className="mt-3">
                  <Review userId={row.userId} onDone={() => setSelected(null)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminKycPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <AdminKycInner />
    </RequireAuth>
  );
}
