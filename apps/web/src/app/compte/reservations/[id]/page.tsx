'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MobileMoneyOperator, type ReservationDetail } from '@monbail/domain';
import { RequireAuth } from '@/components/require-auth';
import { Alert, Badge, Button, Card, CardTitle, Field, Input, Select, Spinner } from '@/components/ui';
import { useReservation } from '@/lib/queries';
import {
  CANCELLATION_POLICY_LABEL,
  PAYMENT_PURPOSE_LABEL,
  PAYMENT_STATUS_LABEL,
  RESERVATION_STATUS_LABEL,
  RESERVATION_STATUS_TONE,
  formatDate,
  formatXOF,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

function Actions({ r }: { r: ReservationDetail }) {
  const { authFetch } = useSession();
  const queryClient = useQueryClient();
  const [operator, setOperator] = useState<string>(MobileMoneyOperator.WAVE);
  const [phone, setPhone] = useState('');
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['reservations', 'detail', r.id] });

  async function call(action: string, path: string, body: unknown): Promise<void> {
    setError(null);
    setInfo(null);
    setBusy(action);
    try {
      await authFetch(path, { method: 'POST', body: JSON.stringify(body) });
      setInfo('Action effectuée.');
      refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(null);
    }
  }

  const estVoyageur = r.role === 'VOYAGEUR';
  const estHote = r.role === 'HOTE';
  const s = r.sequestre?.state;

  return (
    <Card className="space-y-3">
      <CardTitle>Actions</CardTitle>
      {error && <Alert tone="error">{error}</Alert>}
      {info && <Alert tone="success">{info}</Alert>}

      {estHote && r.status === 'DEMANDE' && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="brand"
            loading={busy === 'acc'}
            onClick={() =>
              call('acc', '/reservations/decision', {
                reservationId: r.id,
                decision: 'ACCEPTER',
              })
            }
          >
            Accepter la demande
          </Button>
          <Button
            variant="secondary"
            loading={busy === 'ref'}
            onClick={() =>
              call('ref', '/reservations/decision', {
                reservationId: r.id,
                decision: 'REFUSER',
                motif: motif || undefined,
              })
            }
          >
            Refuser
          </Button>
        </div>
      )}

      {estVoyageur && r.status === 'ACCEPTEE' && (
        <div className="space-y-2">
          <p className="text-xs text-faint">
            Payez le séjour avant le {r.paiementEcheanceLe ? formatDate(r.paiementEcheanceLe) : '—'}.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Opérateur">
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
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+2250700000000"
              />
            </Field>
          </div>
          <Button
            variant="brand"
            loading={busy === 'pay'}
            onClick={() =>
              call('pay', '/reservations/financer', {
                reservationId: r.id,
                operator,
                payerPhone: phone,
              })
            }
          >
            Payer {r.sequestre ? formatXOF(r.sequestre.totalADeposer) : 'le séjour'}
          </Button>
        </div>
      )}

      {estVoyageur && r.status === 'CONFIRMEE' && (
        <Button
          variant="brand"
          loading={busy === 'arr'}
          onClick={() => call('arr', '/reservations/confirmer-arrivee', { reservationId: r.id })}
        >
          Je suis arrivé(e)
        </Button>
      )}

      {['DEMANDE', 'ACCEPTEE', 'CONFIRMEE'].includes(r.status) && (
        <div className="space-y-2 border-t border-ink/[0.06] pt-3">
          <Field label={estHote ? 'Motif d’annulation (obligatoire)' : 'Motif (facultatif)'}>
            <Input value={motif} onChange={(e) => setMotif(e.target.value)} />
          </Field>
          {estVoyageur && r.apercuAnnulation && (
            <p className="text-xs text-faint">
              En annulant maintenant : remboursement de {r.apercuAnnulation.remboursePct}% du séjour (
              {formatXOF(r.apercuAnnulation.remboursementVoyageur)}), hors frais de service.
            </p>
          )}
          <Button
            variant="danger"
            loading={busy === 'ann'}
            onClick={() =>
              call('ann', '/reservations/annuler', {
                reservationId: r.id,
                motif: motif || undefined,
              })
            }
          >
            Annuler la réservation
          </Button>
        </div>
      )}

      {(r.status === 'CONFIRMEE' || r.status === 'EN_COURS') && (
        <div className="space-y-2 border-t border-ink/[0.06] pt-3">
          <Field label="Un problème ? Décrivez-le (litige)">
            <Input value={motif} onChange={(e) => setMotif(e.target.value)} />
          </Field>
          <Button
            variant="secondary"
            loading={busy === 'lit'}
            onClick={() => call('lit', '/reservations/litige', { reservationId: r.id, motif })}
          >
            Ouvrir un litige
          </Button>
        </div>
      )}

      {s === 'SEJOUR_EN_COURS' && r.sequestre?.liberationPrevueLe && (
        <p className="text-xs text-faint">
          Fonds libérés à l’hôte le {formatDate(r.sequestre.liberationPrevueLe)} sans litige.
        </p>
      )}
    </Card>
  );
}

function ReservationContent() {
  const params = useParams<{ id: string }>();
  const { data: r, isLoading, error } = useReservation(params.id);

  if (isLoading) {
    return (
      <div className="grid place-items-center py-32">
        <Spinner />
      </div>
    );
  }
  if (error || !r) {
    return (
      <div className="max-w-3xl space-y-4">
        <Alert tone="error">Réservation introuvable.</Alert>
        <Link href="/compte/reservations" className="text-sm text-brand hover:underline">
          ← Mes réservations
        </Link>
      </div>
    );
  }

  const ri = r.reglementInterieur;

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/compte/reservations" className="text-sm text-brand hover:underline">
        ← Mes réservations
      </Link>

      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-ink sm:text-[28px]">
            {r.listingTitre}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {formatDate(r.dateArrivee)} → {formatDate(r.dateDepart)} · {r.nbNuits} nuit(s) ·{' '}
            {r.nbVoyageurs} voyageur(s)
          </p>
        </div>
        <Badge tone={RESERVATION_STATUS_TONE[r.status]}>{RESERVATION_STATUS_LABEL[r.status]}</Badge>
      </div>

      <Link href={`/annonces/${r.listingId}`} className="text-sm text-brand hover:underline">
        Voir l’annonce →
      </Link>

      <Card>
        <CardTitle>Le séjour</CardTitle>
        <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm text-muted">
          <dt>Prix du séjour</dt>
          <dd className="tabular text-right font-medium text-ink">{formatXOF(r.montantSejour)}</dd>
          {r.sequestre && (
            <>
              <dt>Frais de service</dt>
              <dd className="tabular text-right font-medium text-ink">
                {formatXOF(r.sequestre.fraisService)}
              </dd>
              <dt>Total déposé</dt>
              <dd className="tabular text-right font-medium text-ink">
                {formatXOF(r.sequestre.totalADeposer)}
              </dd>
            </>
          )}
          <dt>Arrivée</dt>
          <dd className="text-right font-medium text-ink">
            {r.heureArriveeDebut} – {r.heureArriveeFin}
          </dd>
          <dt>Départ avant</dt>
          <dd className="text-right font-medium text-ink">{r.heureDepart}</dd>
          <dt>Annulation</dt>
          <dd className="text-right font-medium text-ink">
            {CANCELLATION_POLICY_LABEL[r.politiqueAnnulation]}
          </dd>
        </dl>
        <ul className="mt-2 space-y-0.5 text-xs text-muted">
          <li>{ri.animauxAutorises ? '✓' : '✕'} Animaux</li>
          <li>{ri.fumeurAutorise ? '✓' : '✕'} Fumeur</li>
          <li>{ri.mineursAutorises ? '✓' : '✕'} Mineurs</li>
          <li>{ri.fetesAutorisees ? '✓' : '✕'} Fêtes / événements</li>
        </ul>
        {ri.reglesComplementaires && (
          <p className="mt-2 whitespace-pre-line text-xs text-muted">{ri.reglesComplementaires}</p>
        )}
        {r.message && (
          <p className="mt-2 text-xs text-faint">Message du voyageur : « {r.message} »</p>
        )}
        {r.motifDecision && <p className="mt-2 text-xs text-faint">Motif : {r.motifDecision}</p>}
      </Card>

      <Actions r={r} />

      {r.sequestre && r.sequestre.paiements.length > 0 && (
        <Card>
          <CardTitle>Paiements</CardTitle>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {r.sequestre.paiements.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span>{PAYMENT_PURPOSE_LABEL[p.purpose] ?? p.purpose}</span>
                <span className="tabular">
                  {formatXOF(p.amount)} · {PAYMENT_STATUS_LABEL[p.status] ?? p.status}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default function ReservationPage() {
  return (
    <RequireAuth>
      <ReservationContent />
    </RequireAuth>
  );
}
