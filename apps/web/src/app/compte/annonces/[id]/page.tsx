'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BoostOffer, MobileMoneyOperator } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardTitle,
  Field,
  Input,
  Select,
  Spinner,
} from '@/components/ui';
import { useListing, useMyBoosts, useSalePack, useTarifs } from '@/lib/queries';
import { ApiError, useSession } from '@/lib/session';
import {
  BOOST_OFFER_LABEL,
  BOOST_STATUS_LABEL,
  SALE_PACK_STATUS_LABEL,
  SALE_PACK_TASK_LABEL,
  formatDate,
  formatXOF,
} from '@/lib/labels';

function BoostForm({ listingId }: { listingId: string }) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data: tarifs } = useTarifs();
  const [offer, setOffer] = useState<string>(BoostOffer.REMONTEE_7J);
  const [operator, setOperator] = useState<string>(MobileMoneyOperator.ORANGE);
  const [payerPhone, setPayerPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authFetch(`/listings/${listingId}/boost`, {
        method: 'POST',
        body: JSON.stringify({ offer, operator, payerPhone }),
      });
      setSent(true);
      void qc.invalidateQueries({ queryKey: ['boosts', 'mine'] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Paiement impossible');
    } finally {
      setBusy(false);
    }
  }

  const prix = tarifs?.boost?.[offer as BoostOffer]?.montant;

  if (sent) {
    return (
      <Alert tone="success">
        Paiement Mobile Money lancé. Votre annonce sera mise en avant dès la confirmation (quelques
        secondes en simulateur).
      </Alert>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Offre">
        <Select value={offer} onChange={(e) => setOffer(e.target.value)}>
          {Object.values(BoostOffer).map((o) => (
            <option key={o} value={o}>
              {BOOST_OFFER_LABEL[o]}
              {tarifs?.boost?.[o] ? ` — ${formatXOF(tarifs.boost[o].montant)}` : ''}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Opérateur Mobile Money">
        <Select value={operator} onChange={(e) => setOperator(e.target.value)}>
          {Object.values(MobileMoneyOperator).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Numéro payeur">
        <Input
          value={payerPhone}
          onChange={(e) => setPayerPhone(e.target.value)}
          placeholder="+225XXXXXXXXXX"
          required
        />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" variant="brand" loading={busy}>
        Payer {prix ? formatXOF(prix) : ''} et mettre en avant
      </Button>
    </form>
  );
}

function PackVenteForm({ listingId }: { listingId: string }) {
  const { authFetch } = useSession();
  const qc = useQueryClient();
  const { data: tarifs } = useTarifs();
  const { data: pack } = useSalePack(listingId);
  const [operator, setOperator] = useState<string>(MobileMoneyOperator.ORANGE);
  const [payerPhone, setPayerPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authFetch(`/listings/${listingId}/pack-vente`, {
        method: 'POST',
        body: JSON.stringify({ operator, payerPhone }),
      });
      void qc.invalidateQueries({ queryKey: ['pack-vente', listingId] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Paiement impossible');
    } finally {
      setBusy(false);
    }
  }

  if (pack && pack.status !== 'ANNULE') {
    return (
      <div className="space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <span className="font-medium text-ink">Statut</span>
          <Badge tone={pack.status === 'TERMINE' ? 'success' : 'brand'}>
            {SALE_PACK_STATUS_LABEL[pack.status]}
          </Badge>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted">Vérification foncière</span>
          <span className="text-faint">{SALE_PACK_TASK_LABEL[pack.verifFonciereStatus]}</span>
        </div>
        {pack.verifFonciereNote && (
          <p className="rounded-sm bg-sunken p-2 text-xs text-muted">{pack.verifFonciereNote}</p>
        )}
        <div className="flex items-center justify-between">
          <span className="text-muted">Photos professionnelles</span>
          <span className="text-faint">{SALE_PACK_TASK_LABEL[pack.photosProStatus]}</span>
        </div>
        {pack.boostExpiresAt && (
          <p className="text-xs text-faint">
            Mise en avant incluse jusqu’au {formatDate(pack.boostExpiresAt)}.
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-muted">
        {tarifs && <strong className="text-ink">{formatXOF(tarifs.salePackPrice)}</strong>} —
        vérification du titre foncier par nos équipes, créneau photos professionnelles, et mise en
        avant 14 jours.
      </p>
      <Field label="Opérateur Mobile Money">
        <Select value={operator} onChange={(e) => setOperator(e.target.value)}>
          {Object.values(MobileMoneyOperator).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Numéro payeur">
        <Input
          value={payerPhone}
          onChange={(e) => setPayerPhone(e.target.value)}
          placeholder="+225XXXXXXXXXX"
          required
        />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" variant="brand" loading={busy}>
        Souscrire le pack
      </Button>
    </form>
  );
}

function Content({ id }: { id: string }) {
  const { data: listing, isLoading, error } = useListing(id);
  const { data: boosts } = useMyBoosts();
  const mesBoosts = (boosts ?? []).filter((b) => b.listingId === id);
  const boostActif = mesBoosts.find((b) => b.status === 'ACTIF');

  if (error) {
    return (
      <div className="max-w-2xl">
        <Alert tone="error">Annonce introuvable.</Alert>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-4">
      <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
        ← Mes annonces
      </Link>
      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}

      {listing && (
        <>
          <div>
            <h1 className="text-xl font-medium tracking-tight text-ink">{listing.titre}</h1>
            <p className="text-xs text-faint">Promotion et visibilité de cette annonce.</p>
          </div>

          <Card>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Mise en avant</CardTitle>
              {boostActif && (
                <Badge tone="brand">Active jusqu’au {formatDate(boostActif.expiresAt ?? '')}</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-faint">
              Une annonce mise en avant remonte en tête des résultats de recherche et affiche un
              badge « En avant ».
            </p>
            <div className="mt-3">
              {listing.status === 'PUBLIEE' ? (
                <BoostForm listingId={id} />
              ) : (
                <p className="text-sm text-muted">
                  Seule une annonce publiée peut être mise en avant.
                </p>
              )}
            </div>
          </Card>

          {listing.transactionType === 'VENTE' && (
            <Card>
              <CardTitle>Pack vente sécurisée</CardTitle>
              <div className="mt-3">
                <PackVenteForm listingId={id} />
              </div>
            </Card>
          )}

          {mesBoosts.length > 0 && (
            <Card>
              <CardTitle className="mb-2">Historique des mises en avant</CardTitle>
              <ul className="text-sm">
                {mesBoosts.map((b) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between border-b border-ink/[0.05] py-1.5 last:border-0"
                  >
                    <span className="text-ink">{BOOST_OFFER_LABEL[b.offer]}</span>
                    <span className="text-muted">{BOOST_STATUS_LABEL[b.status]}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export default function PromouvoirPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireAuth>
      <Content id={params.id} />
    </RequireAuth>
  );
}
