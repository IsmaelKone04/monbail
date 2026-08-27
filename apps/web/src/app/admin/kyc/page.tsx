'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { KycDossier } from '@monbail/domain';
import { AdminNav } from '@/components/admin-nav';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, Field, Input } from '@/components/ui';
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
    return <Card>Chargement du dossier…</Card>;
  }

  return (
    <Card className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <h3 className="text-sm font-semibold text-slate-700">Pièces</h3>
        <ul className="mt-2 divide-y text-sm">
          {dossier.documents.map((doc) => (
            <li key={doc.id} className="flex items-center justify-between py-2">
              <span>{DOC_LABEL[doc.type] ?? doc.type}</span>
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
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <p className="font-medium">Compte Mobile Money déclaré</p>
          <p className="text-slate-600">
            {dossier.mobileMoney.operator} · {dossier.mobileMoney.phone} ·{' '}
            {dossier.mobileMoney.accountName}
          </p>
          <p className="mt-1 text-xs text-slate-500">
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

      <div className="flex gap-2">
        <Button onClick={() => decide('VERIFIE')} loading={busy === 'VERIFIE'}>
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
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <h1 className="text-2xl font-bold">Administration</h1>
      <AdminNav />

      {isLoading && <p className="text-sm text-slate-500">Chargement…</p>}
      {error && <Alert tone="error">Chargement impossible.</Alert>}

      {rows && rows.length === 0 && (
        <Alert tone="success">Aucun dossier KYC en attente. 🎉</Alert>
      )}

      {rows && rows.length > 0 && (
        <ul className="divide-y rounded-xl border border-slate-200 bg-white">
          {rows.map((row) => (
            <li key={row.userId} className="px-4 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{row.fullName}</p>
                  <p className="text-xs text-slate-500">
                    {row.phone} · soumis le {formatDate(row.submittedAt)}
                  </p>
                </div>
                <Button
                  variant="secondary"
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
    </main>
  );
}

export default function AdminKycPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <AdminKycInner />
    </RequireAuth>
  );
}
