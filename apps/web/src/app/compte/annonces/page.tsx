'use client';

import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { MyListing } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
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
          <p className="font-medium text-ink">
            <span className="mr-1.5 rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted">
              {TRANSACTION_TYPE_LABEL[listing.transactionType]}
            </span>
            {listing.titre}
          </p>
          <p className="text-xs text-faint">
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
        <p className="text-xs text-faint">
          À la publication, votre {listing.transactionType === 'VENTE' ? 'prix' : 'loyer'} était{' '}
          {listing.prixSuggereEcart > 0 ? '+' : ''}
          {listing.prixSuggereEcart} % vs l’estimation monbail
          {listing.prixSuggere != null &&
            ` (${montantAnnonce(listing)} vs ~${formatXOF(listing.prixSuggere)})`}
          .
        </p>
      )}
      {photosPending > 0 && (
        <p className="text-xs text-faint">{photosPending} photo(s) en cours de filigranage.</p>
      )}

      <div className="flex flex-wrap gap-3 pt-1 text-sm">
        <Link href={`/annonces/${listing.id}`} className="font-medium text-brand hover:underline">
          Voir
        </Link>
        {listing.modifiable && (
          <Link
            href={`/compte/annonces/${listing.id}/modifier`}
            className="font-medium text-brand hover:underline"
          >
            Modifier
          </Link>
        )}
        {listing.status === 'PUBLIEE' && (
          <Link
            href={`/compte/annonces/${listing.id}`}
            className="font-medium text-brand hover:underline"
          >
            ★ Promouvoir
          </Link>
        )}
        {(listing.status === 'REJETEE' || listing.status === 'SUSPENDUE') && (
          <button
            type="button"
            className="font-medium text-brand hover:underline disabled:opacity-50"
            disabled={busy !== null}
            onClick={() => action('resoumettre', 're')}
          >
            Re-soumettre
          </button>
        )}
        {['EN_MODERATION', 'PUBLIEE', 'RESERVEE', 'SUSPENDUE'].includes(listing.status) && (
          <button
            type="button"
            className="font-medium text-critical hover:underline disabled:opacity-50"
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
    <div className="space-y-5">
      <PageHeader
        eyebrow="Votre compte"
        title="Mes annonces"
        actions={
          canPublish ? (
            <Button asChild variant="brand" size="sm">
              <Link href="/compte/annonces/nouvelle">Publier une annonce</Link>
            </Button>
          ) : undefined
        }
      />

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

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {listings && listings.length === 0 && (
        <EmptyState title="Vous n’avez pas encore d’annonce">
          Chaque annonce passe en modération avant d’être visible ; les photos sont filigranées
          automatiquement.
        </EmptyState>
      )}
      <div className="space-y-3">{listings?.map((l) => <Row key={l.id} listing={l} />)}</div>
    </div>
  );
}

export default function MesAnnoncesPage() {
  return (
    <RequireAuth>
      <MesAnnoncesInner />
    </RequireAuth>
  );
}
