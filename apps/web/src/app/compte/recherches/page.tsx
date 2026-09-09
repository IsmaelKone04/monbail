'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { resumeCriteresRecherche, type SavedSearchView } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useSavedSearches } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { formatDate } from '@/lib/labels';

function Row({ recherche, onChange }: { recherche: SavedSearchView; onChange: () => void }) {
  const { authFetch } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function toggleAlerts(): Promise<void> {
    setBusy(true);
    setErr(null);
    try {
      await authFetch(`/recherche/sauvegardees/${recherche.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ alertesActives: !recherche.alertesActives }),
      });
      onChange();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Échec.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    setBusy(true);
    setErr(null);
    try {
      await authFetch(`/recherche/sauvegardees/${recherche.id}`, { method: 'DELETE' });
      onChange();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Échec.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-medium tracking-tight text-ink">{recherche.label}</h2>
            {recherche.nouveauxResultats > 0 && (
              <Badge tone="brand">{recherche.nouveauxResultats} nouveau(x)</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">{resumeCriteresRecherche(recherche.criteres)}</p>
          <p className="mt-1 text-xs text-faint">
            {recherche.derniereVerification
              ? `Dernière vérification le ${formatDate(recherche.derniereVerification)}`
              : 'Pas encore vérifiée'}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Link
            href={`/compte/recherches/${recherche.id}`}
            className="text-sm font-medium text-brand hover:underline"
          >
            Voir les résultats
          </Link>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={toggleAlerts} loading={busy} type="button">
              {recherche.alertesActives ? 'Désactiver les alertes' : 'Activer les alertes'}
            </Button>
            <Button variant="danger" size="sm" onClick={remove} loading={busy} type="button">
              Supprimer
            </Button>
          </div>
        </div>
      </div>
      {err && <p className="mt-2 text-xs font-medium text-critical">{err}</p>}
    </Card>
  );
}

function Inner() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useSavedSearches(true);
  const refresh = (): void => {
    void qc.invalidateQueries({ queryKey: ['recherche', 'sauvegardees'] });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Votre compte"
        title="Mes recherches"
        actions={
          <Button asChild variant="secondary" size="sm">
            <Link href="/assistant-budget">Nouvelle recherche</Link>
          </Button>
        }
      />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {error && <Alert tone="error">Impossible de charger vos recherches.</Alert>}
      {data && data.length === 0 && (
        <EmptyState
          title="Aucune recherche sauvegardée"
          action={
            <Button asChild variant="brand" size="sm">
              <Link href="/assistant-budget">Ouvrir l’assistant budget</Link>
            </Button>
          }
        >
          Depuis l’assistant budget, enregistrez une recherche pour être alerté des nouvelles
          annonces qui y correspondent.
        </EmptyState>
      )}
      {data?.map((r) => <Row key={r.id} recherche={r} onChange={refresh} />)}
    </div>
  );
}

export default function MesRecherchesPage() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
