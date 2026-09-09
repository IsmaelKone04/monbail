'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { MobileMoneyOperator } from '@monbail/domain';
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
  Table,
  TBody,
  TD,
  TR,
} from '@/components/ui';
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
      <Button type="submit" variant="brand" loading={busy}>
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
      <Button type="submit" variant="brand" loading={busy}>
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

function LigneMontant({
  terme,
  valeur,
  fort = false,
  separateur = false,
}: {
  terme: string;
  valeur: string;
  fort?: boolean;
  separateur?: boolean;
}) {
  return (
    <div
      className={`flex justify-between ${separateur ? 'border-t border-ink/[0.06] pt-1' : ''} ${
        fort ? 'font-semibold text-ink' : ''
      }`}
    >
      <dt className={fort ? '' : 'text-muted'}>{terme}</dt>
      <dd className={`tabular ${fort ? '' : 'font-medium text-ink'}`}>{valeur}</dd>
    </div>
  );
}

function SaleEscrowDetailContent() {
  const params = useParams<{ id: string }>();
  const { data: e, isLoading, error } = useSaleEscrow(params.id);
  const { user } = useSession();
  const [annulerOpen, setAnnulerOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="grid place-items-center py-32">
        <Spinner />
      </div>
    );
  }
  if (error || !e) {
    return (
      <div className="max-w-2xl space-y-4">
        <Alert tone="error">Séquestre introuvable.</Alert>
        <Link href="/compte/sequestres" className="text-sm text-brand hover:underline">
          ← Mes séquestres
        </Link>
      </div>
    );
  }

  const estVendeurOuAdmin = e.role === 'VENDEUR' || user?.role === 'ADMIN';

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/compte/sequestres" className="text-sm text-brand hover:underline">
        ← Mes séquestres
      </Link>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-ink">Séquestre de vente</h1>
          <p className="text-sm text-muted">
            {e.role === 'ACHETEUR' ? 'Vous êtes acheteur' : 'Vous êtes vendeur'} ·{' '}
            <Link href={`/annonces/${e.listingId}`} className="text-brand hover:underline">
              voir l’annonce
            </Link>
          </p>
        </div>
        <Badge tone={SALE_ESCROW_STATE_TONE[e.state]}>{SALE_ESCROW_STATE_LABEL[e.state]}</Badge>
      </div>

      <Card>
        <CardTitle>Montants</CardTitle>
        <dl className="mt-2 space-y-1 text-sm">
          <LigneMontant terme="Prix de vente" valeur={formatXOF(e.prixVente)} />
          <LigneMontant terme="Arrhes (sécurisent l’engagement)" valeur={formatXOF(e.arrhes)} />
          <LigneMontant terme="Frais de dossier" valeur={formatXOF(e.fraisService)} />
          <LigneMontant
            terme="Total à déposer (acheteur)"
            valeur={formatXOF(e.totalADeposer)}
            fort
            separateur
          />
          <LigneMontant
            terme="Solde à régler chez le notaire"
            valeur={formatXOF(e.soldeChezNotaire)}
          />
        </dl>
        <p className="mt-3 text-xs text-faint">
          La libération des fonds au vendeur est déclenchée par monbail après constatation de l’acte
          notarié. {e.notaireNom ? `Notaire : ${e.notaireNom}.` : ''}
        </p>
      </Card>

      {e.role === 'ACHETEUR' && e.state === 'INITIEE' && (
        <Card>
          <CardTitle>Déposer les arrhes</CardTitle>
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
          <CardTitle>Compromis de vente</CardTitle>
          <p className="mt-1 text-xs text-faint">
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
            className="text-sm font-medium text-critical hover:underline"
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
          <CardTitle>Paiements</CardTitle>
          <Table className="mt-2">
            <TBody>
              {e.paiements.map((p) => (
                <TR key={p.id}>
                  <TD className="text-muted">{PAYMENT_PURPOSE_LABEL[p.purpose] ?? p.purpose}</TD>
                  <TD numeric className="font-medium">
                    {formatXOF(p.amount)}
                  </TD>
                  <TD className="text-right">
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
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}

      <Card>
        <CardTitle>Historique</CardTitle>
        <ol className="mt-2 space-y-1.5 text-sm text-muted">
          {e.evenements.map((ev, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span>{ev.evenement.replace(/_/g, ' ').toLowerCase()}</span>
              <span className="text-xs text-faint">{formatDate(ev.le)}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

export default function SaleEscrowDetailPage() {
  return (
    <RequireAuth>
      <SaleEscrowDetailContent />
    </RequireAuth>
  );
}
