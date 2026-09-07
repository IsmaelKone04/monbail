'use client';

import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { MyListing } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card } from '@/components/ui';
import { useMyListings } from '@/lib/queries';
import {
  COMMUNE_LABEL,
  LISTING_STATUS_LABEL,
  LISTING_STATUS_TONE,
  TRANSACTION_TYPE_LABEL,
  formatXOF,
  montantAnnonce,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

function Row({ listing }: { listing: MyListing }) {
  const { authFetch } = useSession();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function action(path: string, label: string): Promise<void> {
    setError(null);
    setBusy(label);
    try {
      await authFetch(`/listings/${listing.id}/${path}`, { method: 'POST' });
      queryClient.invalidateQueries({ queryKey: ['listings', 'mine'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(null);
    }
  }

  const photosPending = listing.photos.filter((p) => !p.pretPourAffichage).length;

  return (
    <Card className="space-y-2">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            <span className="mr-1 rounded bg-slate-100 px-1 text-[11px] font-semibold text-slate-600">
              {TRANSACTION_TYPE_LABEL[listing.transactionType]}
            </span>
            {listing.titre}
          </p>
          <p className="text-xs text-slate-500">
            {COMMUNE_LABEL[listing.commune]} — {listing.quartier} · {montantAnnonce(listing)}
          </p>
        </div>
        <Badge tone={LISTING_STATUS_TONE[listing.status]}>
          {LISTING_STATUS_LABEL[listing.status]}
        </Badge>
      </div>

      {listing.motifModeration && (
        <Alert tone="warning">Modération : {listing.motifModeration}</Alert>
      )}
      {listing.prixSuggereEcart != null && Math.abs(listing.prixSuggereEcart) >= 10 && (
        <p className="text-xs text-slate-500">
          À la publication, votre {listing.transactionType === 'VENTE' ? 'prix' : 'loyer'} était{' '}
          {listing.prixSuggereEcart > 0 ? '+' : ''}
          {listing.prixSuggereEcart} % vs l’estimation monbail
          {listing.prixSuggere != null && ` (${montantAnnonce(listing)} vs ~${formatXOF(listing.prixSuggere)})`}
          .
        </p>
      )}
      {photosPending > 0 && (
        <p className="text-xs text-slate-500">{photosPending} photo(s) en cours de filigranage.</p>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <Link href={`/annonces/${listing.id}`} className="text-sm text-brand hover:underline">
          Voir
        </Link>
        {listing.modifiable && (
          <Link
            href={`/compte/annonces/${listing.id}/modifier`}
            className="text-sm text-brand hover:underline"
          >
            Modifier
          </Link>
        )}
        {listing.status === 'PUBLIEE' && (
          <Link
            href={`/compte/annonces/${listing.id}`}
            className="text-sm font-medium text-brand hover:underline"
          >
            ★ Promouvoir
          </Link>
        )}
        {(listing.status === 'REJETEE' || listing.status === 'SUSPENDUE') && (
          <button
            type="button"
            className="text-sm text-brand hover:underline disabled:opacity-50"
            disabled={busy !== null}
            onClick={() => action('resoumettre', 're')}
          >
            Re-soumettre
          </button>
        )}
        {['EN_MODERATION', 'PUBLIEE', 'RESERVEE', 'SUSPENDUE'].includes(listing.status) && (
          <button
            type="button"
            className="text-sm text-red-600 hover:underline disabled:opacity-50"
            disabled={busy !== null}
            onClick={() => action('retirer', 'retr')}
          >
            Retirer
          </button>
        )}
      </div>
    </Card>
  );
}

function MesAnnoncesInner() {
  const { user } = useSession();
  const canPublish = user?.role === 'PROPRIETAIRE' || user?.role === 'GESTIONNAIRE';
  const { data: listings, isLoading } = useMyListings(true);

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Mes annonces</h1>
        {canPublish && (
          <Link
            href="/compte/annonces/nouvelle"
            className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            Publier une annonce
          </Link>
        )}
      </div>

      {!canPublish && (
        <Alert tone="info">
          Seuls les comptes propriétaire ou gestionnaire peuvent publier des annonces.
        </Alert>
      )}

      {user?.kycStatus !== 'VERIFIE' && canPublish && (
        <Alert tone="warning">
          La publication exige une identité vérifiée.{' '}
          <Link href="/compte/verification" className="font-medium underline">
            Vérifier mon identité
          </Link>
          .
        </Alert>
      )}

      {isLoading && <p className="text-sm text-slate-500">Chargement…</p>}
      {listings && listings.length === 0 && (
        <Alert tone="info">Vous n’avez pas encore d’annonce.</Alert>
      )}
      <div className="space-y-3">
        {listings?.map((l) => <Row key={l.id} listing={l} />)}
      </div>
    </main>
  );
}

export default function MesAnnoncesPage() {
  return (
    <RequireAuth>
      <MesAnnoncesInner />
    </RequireAuth>
  );
}
