'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { MobileMoneyOperator } from '@monbail/domain';
import { Alert, Badge, Button, Card, Field, Input, Select } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { MediationPanel } from '@/components/mediation-panel';
import { useEscrow } from '@/lib/queries';
import {
  ESCROW_STATE_LABEL,
  ESCROW_STATE_TONE,
  PAYMENT_PURPOSE_LABEL,
  PAYMENT_STATUS_LABEL,
  formatDate,
  formatXOF,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

const LITIGE_STATES = ['FONDS_SECURISES', 'AVANCE_LIBEREE', 'BAIL_ACTIF'];

function FinancerForm({ escrowId, onDone }: { escrowId: string; onDone: () => void }) {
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
      const res = await authFetch<{ redirectUrl?: string }>('/escrow/financer', {
        method: 'POST',
        body: JSON.stringify({ escrowId, operator, payerPhone }),
      });
      if (res.redirectUrl) {
        // PSP à redirection (CinetPay…) : on envoie le payeur vers la page de paiement.
        window.location.href = res.redirectUrl;
        return;
      }
      onDone();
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
        Payer via Mobile Money
      </Button>
      <p className="text-xs text-slate-500">
        Un paiement est simulé : la confirmation de l’opérateur arrive en quelques secondes, puis
        les fonds sont sécurisés dans le séquestre.
      </p>
    </form>
  );
}

function ConfirmEntreeForm({ escrowId }: { escrowId: string }) {
  const { authFetch } = useSession();
  const [commentaire, setCommentaire] = useState('');
  const [busy, setBusy] = useState<null | 'oui' | 'non'>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(conforme: boolean): Promise<void> {
    setError(null);
    setBusy(conforme ? 'oui' : 'non');
    try {
      await authFetch('/escrow/confirmer-entree', {
        method: 'POST',
        body: JSON.stringify({ escrowId, conforme, commentaire: commentaire || undefined }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Commentaire (facultatif)">
        <Input
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          placeholder="État du logement, réserves éventuelles…"
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => submit(true)} loading={busy === 'oui'} disabled={busy !== null}>
          Le bien est conforme — libérer l’avance
        </Button>
        <Button
          variant="danger"
          onClick={() => submit(false)}
          loading={busy === 'non'}
          disabled={busy !== null}
        >
          Non conforme — demander le remboursement
        </Button>
      </div>
    </div>
  );
}

function LitigeForm({ escrowId }: { escrowId: string }) {
  const { authFetch } = useSession();
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <Alert tone="warning">Litige ouvert. Un médiateur monbail va instruire le dossier.</Alert>
    );
  }

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (motif.trim().length < 10) {
      setError('Décrivez le problème (au moins 10 caractères).');
      return;
    }
    setBusy(true);
    try {
      await authFetch('/escrow/litige', {
        method: 'POST',
        body: JSON.stringify({ escrowId, motif, preuves: [] }),
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ouverture impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Motif du litige">
        <Input
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ce qui ne va pas (au moins 10 caractères)"
        />
      </Field>
      <Button type="submit" variant="danger" loading={busy}>
        Ouvrir un litige
      </Button>
    </form>
  );
}

function EscrowDetailContent() {
  const params = useParams<{ id: string }>();
  const { data: e, isLoading, error, refetch } = useEscrow(params.id);
  const [litigeOpen, setLitigeOpen] = useState(false);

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

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      <Link href="/compte/sequestres" className="text-sm text-brand hover:underline">
        ← Mes séquestres
      </Link>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Séquestre de location</h1>
          <p className="text-sm text-slate-500">
            {e.role === 'LOCATAIRE' ? 'Vous êtes locataire' : 'Vous êtes bailleur'} ·{' '}
            <Link href={`/annonces/${e.listingId}`} className="text-brand hover:underline">
              voir l’annonce
            </Link>
          </p>
        </div>
        <Badge tone={ESCROW_STATE_TONE[e.state]}>{ESCROW_STATE_LABEL[e.state]}</Badge>
      </div>

      <Card>
        <h2 className="text-sm font-semibold text-slate-700">Montants</h2>
        <dl className="mt-2 space-y-1 text-sm text-slate-600">
          <div className="flex justify-between">
            <dt>Avance</dt>
            <dd className="font-medium">{formatXOF(e.avance)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Caution</dt>
            <dd className="font-medium">{formatXOF(e.caution)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Frais de service</dt>
            <dd className="font-medium">{formatXOF(e.fraisService)}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-100 pt-1">
            <dt className="font-semibold text-slate-700">Total à déposer (locataire)</dt>
            <dd className="font-semibold">{formatXOF(e.totalADeposer)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Commission monbail (sur l’avance)</dt>
            <dd className="font-medium">{formatXOF(e.commission)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Avance nette versée au bailleur</dt>
            <dd className="font-medium">{formatXOF(e.netProprietaire)}</dd>
          </div>
        </dl>
      </Card>

      {e.role === 'LOCATAIRE' && e.state === 'INITIEE' && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-700">Déposer les fonds</h2>
          <div className="mt-3">
            <FinancerForm escrowId={e.id} onDone={() => void refetch()} />
          </div>
        </Card>
      )}

      {e.state === 'PAIEMENT_EN_ATTENTE' && (
        <Alert tone="info">
          Paiement en cours de confirmation par l’opérateur… cette page se met à jour toute seule.
        </Alert>
      )}

      {e.role === 'LOCATAIRE' && e.state === 'FONDS_SECURISES' && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-700">Confirmer votre entrée</h2>
          <p className="mt-1 text-xs text-slate-500">
            Après avoir visité et pris possession du logement, confirmez que tout est conforme pour
            libérer l’avance au bailleur.
            {e.retractationDeadline
              ? ` Rétractation possible jusqu’au ${formatDate(e.retractationDeadline)}.`
              : ''}
          </p>
          <div className="mt-3">
            <ConfirmEntreeForm escrowId={e.id} />
          </div>
        </Card>
      )}

      {e.role === 'LOCATAIRE' &&
        ['FONDS_SECURISES', 'AVANCE_LIBEREE', 'BAIL_ACTIF'].includes(e.state) && (
          <Card>
            <h2 className="text-sm font-semibold text-slate-700">Préparer votre emménagement</h2>
            <p className="mt-1 text-xs text-slate-500">
              Besoin d’aide pour transporter vos biens ou remettre le logement en état ? Estimez un
              déménagement ou un ménage auprès de prestataires référencés.
            </p>
            <Link href={`/services/demande?escrowId=${e.id}`} className="mt-3 inline-block">
              <Button variant="secondary">Déménagement & ménage</Button>
            </Link>
          </Card>
        )}

      {LITIGE_STATES.includes(e.state) && (
        <Card>
          <button
            type="button"
            onClick={() => setLitigeOpen((o) => !o)}
            className="text-sm font-medium text-red-600 hover:underline"
          >
            {litigeOpen ? 'Fermer' : 'Un problème ? Ouvrir un litige'}
          </button>
          {litigeOpen && (
            <div className="mt-3">
              <LitigeForm escrowId={e.id} />
            </div>
          )}
        </Card>
      )}

      {e.state === 'LITIGE' && (
        <>
          <Alert tone="warning">
            Ce séquestre est en litige. Échangez avec le médiateur monbail ci-dessous ; les fonds
            restent bloqués jusqu’à la décision.
          </Alert>
          <MediationPanel escrowId={params.id} />
        </>
      )}
      {e.state === 'CLOTUREE' && <MediationPanel escrowId={params.id} />}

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

export default function EscrowDetailPage() {
  return (
    <RequireAuth>
      <EscrowDetailContent />
    </RequireAuth>
  );
}
