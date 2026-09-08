'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { MobileMoneyOperator } from '@monbail/domain';
import { Alert, Badge, Button, Card, Field, Input, Select } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useSaleEscrow } from '@/lib/queries';
import {
  PAYMENT_PURPOSE_LABEL,
  PAYMENT_STATUS_LABEL,
  SALE_ESCROW_STATE_LABEL,
  SALE_ESCROW_STATE_TONE,
  formatDate,
  formatXOF,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

const ANNULABLE = ['ARRHES_EN_ATTENTE', 'ARRHES_SECURISEES', 'COMPROMIS_SIGNE'];

function ArrhesForm({ saleEscrowId }: { saleEscrowId: string }) {
  const { authFetch } = useSession();
  const [operator, setOperator] = useState<string>(MobileMoneyOperator.ORANGE);
  const [payerPhone, setPayerPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await authFetch<{ redirectUrl?: string }>('/sequestre-vente/arrhes', {
        method: 'POST',
        body: JSON.stringify({ saleEscrowId, operator, payerPhone }),
      });
      if (res.redirectUrl) {
        window.location.href = res.redirectUrl;
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Paiement impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Opérateur Mobile Money">
        <Select value={operator} onChange={(e) => setOperator(e.target.value)}>
          {Object.values(MobileMoneyOperator).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Numéro à débiter" hint="Format +225XXXXXXXXXX">
        <Input
          value={payerPhone}
          onChange={(e) => setPayerPhone(e.target.value)}
          placeholder="+2250700000000"
        />
      </Field>
      <Button type="submit" loading={busy}>
        Déposer les arrhes
      </Button>
    </form>
  );
}

function CompromisForm({ saleEscrowId }: { saleEscrowId: string }) {
  const { authFetch } = useSession();
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await authFetch('/sequestre-vente/compromis', {
        method: 'POST',
        body: JSON.stringify({ saleEscrowId, reference: reference || undefined }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Référence du compromis (facultatif)">
        <Input value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy}>
        Enregistrer le compromis signé
      </Button>
    </form>
  );
}

function AnnulerForm({ saleEscrowId }: { saleEscrowId: string }) {
  const { authFetch } = useSession();
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (motif.trim().length < 10) {
      setError('Précisez le motif (au moins 10 caractères).');
      return;
    }
    setBusy(true);
    try {
      await authFetch('/sequestre-vente/annuler', {
        method: 'POST',
        body: JSON.stringify({ saleEscrowId, motif }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Annulation impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Motif de l’annulation">
        <Input value={motif} onChange={(e) => setMotif(e.target.value)} />
      </Field>
      <Button type="submit" variant="danger" loading={busy}>
        Annuler la vente et rembourser
      </Button>
    </form>
  );
}

function SaleEscrowDetailContent() {
  const params = useParams<{ id: string }>();
  const { data: e, isLoading, error } = useSaleEscrow(params.id);
  const { user } = useSession();
  const [annulerOpen, setAnnulerOpen] = useState(false);

  if (isLoading) {
    return <main className="mx-auto max-w-2xl px-5 py-12 text-sm text-slate-500">Chargement…</main>;
  }
  if (error || !e) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-12">
        <Alert tone="error">Séquestre introuvable.</Alert>
        <Link
          href="/compte/sequestres"
          className="mt-4 inline-block text-sm text-brand hover:underline"
        >
          ← Mes séquestres
        </Link>
      </main>
    );
  }

  const estVendeurOuAdmin = e.role === 'VENDEUR' || user?.role === 'ADMIN';

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <Link href="/compte/sequestres" className="text-sm text-brand hover:underline">
        ← Mes séquestres
      </Link>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Séquestre de vente</h1>
          <p className="text-sm text-slate-500">
            {e.role === 'ACHETEUR' ? 'Vous êtes acheteur' : 'Vous êtes vendeur'} ·{' '}
            <Link href={`/annonces/${e.listingId}`} className="text-brand hover:underline">
              voir l’annonce
            </Link>
          </p>
        </div>
        <Badge tone={SALE_ESCROW_STATE_TONE[e.state]}>{SALE_ESCROW_STATE_LABEL[e.state]}</Badge>
      </div>

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Montants</h2>
        <dl className="mt-2 space-y-1 text-sm text-slate-600">
          <div className="flex justify-between">
            <dt>Prix de vente</dt>
            <dd className="font-medium">{formatXOF(e.prixVente)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Arrhes (sécurisent l’engagement)</dt>
            <dd className="font-medium">{formatXOF(e.arrhes)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Frais de dossier</dt>
            <dd className="font-medium">{formatXOF(e.fraisService)}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-100 pt-1">
            <dt className="font-semibold text-slate-700">Total à déposer (acheteur)</dt>
            <dd className="font-semibold">{formatXOF(e.totalADeposer)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Solde à régler chez le notaire</dt>
            <dd className="font-medium">{formatXOF(e.soldeChezNotaire)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">
          La libération des fonds au vendeur est déclenchée par monbail après constatation de l’acte
          notarié. {e.notaireNom ? `Notaire : ${e.notaireNom}.` : ''}
        </p>
      </Card>

      {e.role === 'ACHETEUR' && e.state === 'INITIEE' && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-700">Déposer les arrhes</h2>
          <div className="mt-3">
            <ArrhesForm saleEscrowId={e.id} />
          </div>
        </Card>
      )}

      {e.state === 'ARRHES_EN_ATTENTE' && (
        <Alert tone="info">Paiement des arrhes en cours de confirmation par l’opérateur…</Alert>
      )}

      {estVendeurOuAdmin && e.state === 'ARRHES_SECURISEES' && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-700">Compromis de vente</h2>
          <p className="mt-1 text-xs text-slate-500">
            Enregistrez la signature du compromis chez le notaire pour poursuivre.
          </p>
          <div className="mt-3">
            <CompromisForm saleEscrowId={e.id} />
          </div>
        </Card>
      )}

      {e.state === 'COMPROMIS_SIGNE' && (
        <Alert tone="info">
          Compromis signé. monbail libérera les fonds au vendeur après constatation de l’acte
          notarié.
        </Alert>
      )}

      {ANNULABLE.includes(e.state) && (
        <Card>
          <button
            type="button"
            onClick={() => setAnnulerOpen((o) => !o)}
            className="text-sm font-medium text-red-600 hover:underline"
          >
            {annulerOpen ? 'Fermer' : 'Annuler la vente'}
          </button>
          {annulerOpen && (
            <div className="mt-3">
              <AnnulerForm saleEscrowId={e.id} />
            </div>
          )}
        </Card>
      )}

      {e.paiements.length > 0 && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-700">Paiements</h2>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {e.paiements.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-1.5 text-slate-600">
                    {PAYMENT_PURPOSE_LABEL[p.purpose] ?? p.purpose}
                  </td>
                  <td className="py-1.5 text-right font-medium">{formatXOF(p.amount)}</td>
                  <td className="py-1.5 text-right">
                    <Badge
                      tone={
                        p.status === 'CONFIRME'
                          ? 'success'
                          : p.status === 'ECHOUE'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {PAYMENT_STATUS_LABEL[p.status] ?? p.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Historique</h2>
        <ol className="mt-2 space-y-1.5 text-sm text-slate-600">
          {e.evenements.map((ev, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span>{ev.evenement.replace(/_/g, ' ').toLowerCase()}</span>
              <span className="text-xs text-slate-400">{formatDate(ev.le)}</span>
            </li>
          ))}
        </ol>
      </Card>
    </main>
  );
}

export default function SaleEscrowDetailPage() {
  return (
    <RequireAuth>
      <SaleEscrowDetailContent />
    </RequireAuth>
  );
}
