'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ListingModerationView } from '@monbail/domain';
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
import { useAdminPendingListings } from '@/lib/queries';
import {
  COMMUNE_LABEL,
  KYC_LABEL,
  PROPERTY_TYPE_LABEL,
  TRANSACTION_TYPE_LABEL,
  formatDate,
  formatXOF,
  montantAnnonce,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

function Review({ id, onDone }: { id: string; onDone: () => void }) {
  const { authFetch } = useSession();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'listings', id],
    queryFn: () => authFetch<ListingModerationView>(`/admin/listings/${id}`),
  });
  const [motif, setMotif] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(decision: 'PUBLIER' | 'REJETER' | 'SUSPENDRE'): Promise<void> {
    setError(null);
    if (decision !== 'PUBLIER' && motif.trim().length < 5) {
      setError('Indiquez un motif (5 caractères min).');
      return;
    }
    setBusy(decision);
    try {
      await authFetch(`/admin/listings/${id}/moderation`, {
        method: 'POST',
        body: JSON.stringify({ decision, motif: motif.trim() || undefined }),
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'listings', 'pending'] });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Décision impossible');
    } finally {
      setBusy(null);
    }
  }

  if (isLoading || !data) {
    return (
      <Card>
        <p className="text-sm text-faint">Chargement du dossier…</p>
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-1 text-sm text-muted">
        <p>
          <span className="font-medium text-ink">{data.titre}</span> — {COMMUNE_LABEL[data.commune]} ·{' '}
          {data.quartier}
        </p>
        <p>{data.description}</p>
        <p>
          <span className="font-medium text-ink">
            {TRANSACTION_TYPE_LABEL[data.transactionType]}
          </span>{' '}
          · {PROPERTY_TYPE_LABEL[data.type]} · {data.surfaceM2} m²
          {data.nombrePieces != null ? ` · ${data.nombrePieces} pièce(s)` : ''} · {montantAnnonce(data)}
          {(data.transactionType === 'LOCATION' || data.transactionType === 'LOCATION_VENTE') &&
          data.avanceMois != null
            ? ` · avance ${data.avanceMois} mois · caution ${data.cautionMois ?? 0} mois`
            : ''}
          {data.transactionType === 'LOCATION_VENTE' && data.prixConvenu != null
            ? ` · prix convenu ${formatXOF(data.prixConvenu)} · ${data.partAchatPourcentage}% crédité · option ${data.dureeOptionMois} mois`
            : ''}
        </p>
        <p>Adresse : {data.adresseDeclaree}</p>
        <p>
          Propriétaire : KYC{' '}
          <Badge tone={data.proprietaireKyc === 'VERIFIE' ? 'success' : 'danger'}>
            {KYC_LABEL[data.proprietaireKyc as keyof typeof KYC_LABEL] ?? data.proprietaireKyc}
          </Badge>{' '}
          · {data.proprietairePhone}
        </p>
      </div>

      <div className="rounded-sm bg-sunken p-3 text-sm">
        <p className="font-medium text-ink">Rattachement</p>
        {data.zoneNonDesservie && (
          <p className="text-premium">Quartier déclaré non desservi par la CIE/SODECI.</p>
        )}
        <ul className="text-muted">
          {data.compteurCie && <li>Compteur CIE : {data.compteurCie}</li>}
          {data.compteurSodeci && <li>Compteur SODECI : {data.compteurSodeci}</li>}
          {data.referenceFonciere && <li>Référence foncière : {data.referenceFonciere}</li>}
          {!data.compteurCie && !data.compteurSodeci && !data.referenceFonciere && (
            <li>Aucun identifiant — anti-doublon par proximité GPS.</li>
          )}
        </ul>
      </div>

      <div>
        <p className="text-sm font-medium text-ink">Photos originales</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {data.photosOriginales.map((p) => (
            <a key={p.id} href={p.viewUrl} target="_blank" rel="noreferrer" className="block">
              <Image
                src={p.viewUrl}
                alt=""
                width={128}
                height={96}
                sizes="128px"
                className="h-24 w-32 rounded-sm object-cover ring-1 ring-inset ring-ink/[0.08]"
              />
            </a>
          ))}
        </div>
      </div>

      {data.videoOriginale && (
        <div>
          <p className="text-sm font-medium text-ink">Vidéo originale</p>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- revue anti-fraude, pas un contenu diffusé au public */}
          <video
            controls
            preload="metadata"
            src={data.videoOriginale.viewUrl}
            className="mt-2 aspect-video w-full max-w-md rounded-sm bg-sunken ring-1 ring-inset ring-ink/[0.08]"
          />
        </div>
      )}

      <Field label="Motif (obligatoire pour rejet / suspension)">
        <Input value={motif} onChange={(e) => setMotif(e.target.value)} />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button variant="brand" onClick={() => decide('PUBLIER')} loading={busy === 'PUBLIER'}>
          Publier
        </Button>
        <Button variant="danger" onClick={() => decide('REJETER')} loading={busy === 'REJETER'}>
          Rejeter
        </Button>
        <Button
          variant="secondary"
          onClick={() => decide('SUSPENDRE')}
          loading={busy === 'SUSPENDRE'}
        >
          Suspendre
        </Button>
        <Button variant="ghost" type="button" onClick={onDone}>
          Fermer
        </Button>
      </div>
    </Card>
  );
}

function AdminAnnoncesInner() {
  const { data: rows, isLoading, error } = useAdminPendingListings(true);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title={`Modération des annonces${rows?.length ? ` · ${rows.length}` : ''}`}
      />

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}
      {error && <Alert tone="error">Chargement impossible.</Alert>}
      {rows && rows.length === 0 && (
        <EmptyState title="Aucune annonce en attente">
          Les annonces déposées par les bailleurs passent ici avant publication.
        </EmptyState>
      )}

      {rows && rows.length > 0 && (
        <ul className="overflow-hidden rounded-lg bg-surface ring-1 ring-inset ring-ink/[0.06]">
          {rows.map((row) => (
            <li key={row.id} className="border-b border-ink/[0.05] px-4 py-3 last:border-0">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    <span className="mr-1.5 rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted">
                      {TRANSACTION_TYPE_LABEL[row.transactionType]}
                    </span>
                    {row.titre}
                  </p>
                  <p className="text-xs text-faint">
                    {PROPERTY_TYPE_LABEL[row.type]} · {COMMUNE_LABEL[row.commune]} · {row.quartier} ·{' '}
                    {formatXOF(row.montant)}
                    {row.transactionType === 'LOCATION' || row.transactionType === 'LOCATION_VENTE'
                      ? '/mois'
                      : ''}{' '}
                    · {row.nbPhotos} photo(s) ·{' '}
                    {row.proprietaireNom} (KYC {row.proprietaireKyc})
                    {row.zoneNonDesservie ? ' · zone non desservie' : ''} · soumis le{' '}
                    {formatDate(row.soumiseLe)}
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

export default function AdminAnnoncesPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <AdminAnnoncesInner />
    </RequireAuth>
  );
}
