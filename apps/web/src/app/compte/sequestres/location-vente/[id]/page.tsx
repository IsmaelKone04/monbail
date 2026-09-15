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
import { MediationPanel } from '@/components/mediation-panel';
import { useLocationVenteEscrow } from '@/lib/queries';
import {
  LOCATION_VENTE_ESCROW_STATE_LABEL,
  LOCATION_VENTE_ESCROW_STATE_TONE,
  PAYMENT_PURPOSE_LABEL,
  PAYMENT_STATUS_LABEL,
  formatDate,
  formatXOF,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

const LITIGE_STATES = ['FONDS_SECURISES', 'BAIL_ACTIF', 'OPTION_LEVEE'];
const ANNULABLE = ['FONDS_SECURISES', 'BAIL_ACTIF'];

function FinancerForm({ locationVenteEscrowId }: { locationVenteEscrowId: string }) {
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
      const res = await authFetch<{ redirectUrl?: string }>('/sequestre-location-vente/financer', {
        method: 'POST',
        body: JSON.stringify({ locationVenteEscrowId, operator, payerPhone }),
      });
      if (res.redirectUrl) window.location.href = res.redirectUrl;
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
        <Input value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} placeholder="+2250700000000" />
      </Field>
      <Button type="submit" variant="brand" loading={busy}>
        Payer l’avance, la caution et les frais
      </Button>
    </form>
  );
}

function ConfirmEntreeForm({ locationVenteEscrowId }: { locationVenteEscrowId: string }) {
  const { authFetch } = useSession();
  const [commentaire, setCommentaire] = useState('');
  const [busy, setBusy] = useState<null | 'oui' | 'non'>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(conforme: boolean): Promise<void> {
    setError(null);
    setBusy(conforme ? 'oui' : 'non');
    try {
      await authFetch('/sequestre-location-vente/confirmer-entree', {
        method: 'POST',
        body: JSON.stringify({ locationVenteEscrowId, conforme, commentaire: commentaire || undefined }),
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
        <Input value={commentaire} onChange={(e) => setCommentaire(e.target.value)} placeholder="État du logement…" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="brand" onClick={() => submit(true)} loading={busy === 'oui'} disabled={busy !== null}>
          Le bien est conforme — libérer l’avance
        </Button>
        <Button variant="danger" onClick={() => submit(false)} loading={busy === 'non'} disabled={busy !== null}>
          Non conforme — demander le remboursement
        </Button>
      </div>
    </div>
  );
}

function EcheanceForm({ locationVenteEscrowId }: { locationVenteEscrowId: string }) {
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
      const res = await authFetch<{ redirectUrl?: string }>('/sequestre-location-vente/echeance', {
        method: 'POST',
        body: JSON.stringify({ locationVenteEscrowId, operator, payerPhone }),
      });
      if (res.redirectUrl) window.location.href = res.redirectUrl;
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
        <Input value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} placeholder="+2250700000000" />
      </Field>
      <Button type="submit" variant="brand" loading={busy}>
        Payer l’échéance du mois
      </Button>
    </form>
  );
}

function LeverOptionButton({ locationVenteEscrowId }: { locationVenteEscrowId: string }) {
  const { authFetch } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function submit(): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      await authFetch('/sequestre-location-vente/option/lever', {
        method: 'POST',
        body: JSON.stringify({ locationVenteEscrowId }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && <Alert tone="error">{error}</Alert>}
      {confirmOpen ? (
        <div className="space-y-2">
          <Alert tone="warning">
            Une fois l’option levée, un administrateur monbail constatera l’acte notarié et
            libérera le crédit-achat accumulé au vendeur. Confirmez-vous vouloir lever l’option ?
          </Alert>
          <div className="flex gap-2">
            <Button variant="brand" onClick={submit} loading={busy}>
              Oui, lever l’option
            </Button>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={busy}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="brand" onClick={() => setConfirmOpen(true)}>
          Lever l’option d’achat
        </Button>
      )}
    </div>
  );
}

function AnnulerForm({ locationVenteEscrowId }: { locationVenteEscrowId: string }) {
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
      await authFetch('/sequestre-location-vente/annuler', {
        method: 'POST',
        body: JSON.stringify({ locationVenteEscrowId, motif }),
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
      <Alert tone="warning">
        Le crédit-achat déjà accumulé reste acquis au bailleur — seule la caution encore détenue
        (si l’entrée a été confirmée) ou l’intégralité du dépôt (avant l’entrée) est remboursée.
      </Alert>
      <Field label="Motif de l’annulation">
        <Input value={motif} onChange={(e) => setMotif(e.target.value)} />
      </Field>
      <Button type="submit" variant="danger" loading={busy}>
        Annuler la location-vente
      </Button>
    </form>
  );
}

function OptionExpireeForm({ locationVenteEscrowId }: { locationVenteEscrowId: string }) {
  const { authFetch } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      await authFetch('/sequestre-location-vente/option/expiree', {
        method: 'POST',
        body: JSON.stringify({ locationVenteEscrowId }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && <Alert tone="error">{error}</Alert>}
      <Button variant="secondary" size="sm" onClick={submit} loading={busy}>
        Constater le délai dépassé — clôturer
      </Button>
    </div>
  );
}

function LitigeForm({ locationVenteEscrowId }: { locationVenteEscrowId: string }) {
  const { authFetch } = useSession();
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (motif.trim().length < 10) {
      setError('Décrivez le litige (au moins 10 caractères).');
      return;
    }
    setBusy(true);
    try {
      await authFetch('/sequestre-location-vente/litige', {
        method: 'POST',
        body: JSON.stringify({ locationVenteEscrowId, motif }),
      });
      setEnvoye(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ouverture du litige impossible');
    } finally {
      setBusy(false);
    }
  }

  if (envoye) return <Alert tone="warning">Litige ouvert. Un médiateur monbail va instruire le dossier.</Alert>;

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Motif du litige">
        <Input value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Décrivez la situation" />
      </Field>
      <Button type="submit" variant="danger" loading={busy}>
        Ouvrir un litige
      </Button>
    </form>
  );
}

function LigneMontant({ terme, valeur, fort = false }: { terme: string; valeur: string; fort?: boolean }) {
  return (
    <div className={`flex justify-between ${fort ? 'font-semibold text-ink' : ''}`}>
      <dt className={fort ? '' : 'text-muted'}>{terme}</dt>
      <dd className={`tabular ${fort ? '' : 'font-medium text-ink'}`}>{valeur}</dd>
    </div>
  );
}

function LocationVenteDetailContent() {
  const params = useParams<{ id: string }>();
  const { data: e, isLoading, error } = useLocationVenteEscrow(params.id);
  const [litigeOpen, setLitigeOpen] = useState(false);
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

  const estAcheteurLocataire = e.role === 'ACHETEUR_LOCATAIRE';
  const optionExpiree = e.dateLimiteOption != null && new Date(e.dateLimiteOption).getTime() < Date.now();

  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/compte/sequestres" className="text-sm text-brand hover:underline">
        ← Mes séquestres
      </Link>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-ink">Séquestre location-vente</h1>
          <p className="text-sm text-muted">
            {estAcheteurLocataire ? 'Vous êtes acheteur-locataire' : 'Vous êtes bailleur'} ·{' '}
            <Link href={`/annonces/${e.listingId}`} className="text-brand hover:underline">
              voir l’annonce
            </Link>
          </p>
        </div>
        <Badge tone={LOCATION_VENTE_ESCROW_STATE_TONE[e.state]}>
          {LOCATION_VENTE_ESCROW_STATE_LABEL[e.state]}
        </Badge>
      </div>

      <Card>
        <CardTitle>Montants</CardTitle>
        <dl className="mt-2 space-y-1 text-sm">
          <LigneMontant terme="Loyer mensuel" valeur={formatXOF(e.loyerMensuel)} />
          <LigneMontant terme="Avance" valeur={formatXOF(e.avance)} />
          <LigneMontant terme="Caution" valeur={formatXOF(e.caution)} />
          <LigneMontant terme="Frais de service" valeur={formatXOF(e.fraisService)} />
          <LigneMontant terme="Total à déposer (entrée)" valeur={formatXOF(e.totalADeposer)} fort />
          <LigneMontant terme="Prix d’achat convenu" valeur={formatXOF(e.prixConvenu)} />
          <LigneMontant terme="Part créditée / mensualité" valeur={`${e.partAchatPourcentage}%`} />
          <LigneMontant
            terme="Crédit-achat accumulé"
            valeur={`${formatXOF(e.montantCreditAchatAccumule)} (${e.nombreEcheancesPayees} échéance(s))`}
            fort
          />
          {e.dateLimiteOption && (
            <LigneMontant
              terme="Option d’achat valable jusqu’au"
              valeur={formatDate(e.dateLimiteOption)}
            />
          )}
        </dl>
        <p className="mt-3 text-xs text-faint">
          Si l’option n’est pas levée à temps (ou en cas d’annulation), le crédit-achat accumulé
          reste acquis au bailleur — il n’est pas remboursé.
        </p>
      </Card>

      {estAcheteurLocataire && e.state === 'INITIEE' && (
        <Card>
          <CardTitle>Déposer l’avance, la caution et les frais</CardTitle>
          <div className="mt-3">
            <FinancerForm locationVenteEscrowId={e.id} />
          </div>
        </Card>
      )}

      {e.state === 'PAIEMENT_EN_ATTENTE' && (
        <Alert tone="info">Paiement en cours de confirmation par l’opérateur…</Alert>
      )}

      {estAcheteurLocataire && e.state === 'FONDS_SECURISES' && (
        <Card>
          <CardTitle>Confirmer l’entrée dans les lieux</CardTitle>
          <div className="mt-3">
            <ConfirmEntreeForm locationVenteEscrowId={e.id} />
          </div>
        </Card>
      )}

      {estAcheteurLocataire && e.state === 'BAIL_ACTIF' && !optionExpiree && (
        <Card>
          <CardTitle>Échéance du mois</CardTitle>
          <p className="mt-1 text-xs text-faint">
            Payez chaque mois quand vous êtes prêt — {e.nombreEcheancesPayees} échéance(s) déjà réglée(s).
          </p>
          <div className="mt-3">
            <EcheanceForm locationVenteEscrowId={e.id} />
          </div>
        </Card>
      )}

      {estAcheteurLocataire && e.state === 'BAIL_ACTIF' && !optionExpiree && (
        <Card>
          <CardTitle>Lever l’option d’achat</CardTitle>
          <div className="mt-3">
            <LeverOptionButton locationVenteEscrowId={e.id} />
          </div>
        </Card>
      )}

      {e.state === 'BAIL_ACTIF' && optionExpiree && (
        <Card>
          <CardTitle>Délai d’option dépassé</CardTitle>
          <p className="mt-1 text-xs text-faint">
            Le délai pour lever l’option est passé. Constatez la clôture pour libérer le
            crédit-achat au bailleur.
          </p>
          <div className="mt-3">
            <OptionExpireeForm locationVenteEscrowId={e.id} />
          </div>
        </Card>
      )}

      {e.state === 'OPTION_LEVEE' && (
        <Alert tone="info">
          Option levée. Un administrateur monbail constatera l’acte notarié et libérera le
          crédit-achat au vendeur — le solde est réglé directement chez le notaire.
        </Alert>
      )}

      {ANNULABLE.includes(e.state) && (
        <Card>
          <button
            type="button"
            onClick={() => setAnnulerOpen((o) => !o)}
            className="text-sm font-medium text-critical hover:underline"
          >
            {annulerOpen ? 'Fermer' : 'Annuler la location-vente'}
          </button>
          {annulerOpen && (
            <div className="mt-3">
              <AnnulerForm locationVenteEscrowId={e.id} />
            </div>
          )}
        </Card>
      )}

      {LITIGE_STATES.includes(e.state) && (
        <Card>
          <button
            type="button"
            onClick={() => setLitigeOpen((o) => !o)}
            className="text-sm font-medium text-critical hover:underline"
          >
            {litigeOpen ? 'Fermer' : 'Un problème ? Ouvrir un litige'}
          </button>
          {litigeOpen && (
            <div className="mt-3">
              <LitigeForm locationVenteEscrowId={e.id} />
            </div>
          )}
        </Card>
      )}

      {(e.state === 'LITIGE' || e.state === 'CLOTUREE') && (
        <MediationPanel escrowId={params.id} basePath="/sequestre-location-vente" />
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
                        p.status === 'CONFIRME' ? 'success' : p.status === 'ECHOUE' ? 'danger' : 'warning'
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

export default function LocationVenteEscrowDetailPage() {
  return (
    <RequireAuth>
      <LocationVenteDetailContent />
    </RequireAuth>
  );
}
