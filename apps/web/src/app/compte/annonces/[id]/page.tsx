'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BoostOffer, MobileMoneyOperator } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, Field, Input, Select } from '@/components/ui';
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
      <Button type="submit" loading={busy}>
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
          <span className="font-medium">Statut</span>
          <Badge tone={pack.status === 'TERMINE' ? 'success' : 'brand'}>
            {SALE_PACK_STATUS_LABEL[pack.status]}
          </Badge>
        </div>
        <div className="flex items-center justify-between">
          <span>Vérification foncière</span>
          <span className="text-slate-500">{SALE_PACK_TASK_LABEL[pack.verifFonciereStatus]}</span>
        </div>
        {pack.verifFonciereNote && (
          <p className="rounded bg-slate-50 p-2 text-xs text-slate-600">{pack.verifFonciereNote}</p>
        )}
        <div className="flex items-center justify-between">
          <span>Photos professionnelles</span>
          <span className="text-slate-500">{SALE_PACK_TASK_LABEL[pack.photosProStatus]}</span>
        </div>
        {pack.boostExpiresAt && (
          <p className="text-xs text-slate-500">
            Mise en avant incluse jusqu’au {formatDate(pack.boostExpiresAt)}.
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-slate-600">
        {tarifs && <strong>{formatXOF(tarifs.salePackPrice)}</strong>} — vérification du titre foncier
        par nos équipes, créneau photos professionnelles, et mise en avant 14 jours.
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
      <Button type="submit" loading={busy}>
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
      <main className="mx-auto max-w-2xl px-5 py-8">
        <Alert tone="error">Annonce introuvable.</Alert>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-8">
      <Link href="/compte/annonces" className="text-sm text-brand hover:underline">
        ← Mes annonces
      </Link>
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {listing && (
        <>
          <div>
            <h1 className="text-xl font-bold">{listing.titre}</h1>
            <p className="text-xs text-slate-500">Promotion et visibilité de cette annonce.</p>
          </div>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700">Mise en avant</h2>
              {boostActif && (
                <Badge tone="brand">
                  Active jusqu’au {formatDate(boostActif.expiresAt ?? '')}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Une annonce mise en avant remonte en tête des résultats de recherche et affiche un
              badge « En avant ».
            </p>
            <div className="mt-3">
              {listing.status === 'PUBLIEE' ? (
                <BoostForm listingId={id} />
              ) : (
                <p className="text-sm text-slate-500">
                  Seule une annonce publiée peut être mise en avant.
                </p>
              )}
            </div>
          </Card>

          {listing.transactionType === 'VENTE' && (
            <Card>
              <h2 className="text-sm font-semibold text-slate-700">Pack vente sécurisée</h2>
              <div className="mt-3">
                <PackVenteForm listingId={id} />
              </div>
            </Card>
          )}

          {mesBoosts.length > 0 && (
            <Card>
              <h2 className="mb-2 text-sm font-semibold text-slate-700">Historique des mises en avant</h2>
              <ul className="divide-y divide-slate-100 text-sm">
                {mesBoosts.map((b) => (
                  <li key={b.id} className="flex items-center justify-between py-1.5">
                    <span>{BOOST_OFFER_LABEL[b.offer]}</span>
                    <span className="text-slate-500">{BOOST_STATUS_LABEL[b.status]}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </main>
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
