'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { arbitrageLocationVenteSchema, arbitrageSchema } from '@monbail/domain';
import { MediationPanel } from '@/components/mediation-panel';
import { RequireAuth } from '@/components/require-auth';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardTitle,
  Field,
  Input,
  PageHeader,
  Select,
} from '@/components/ui';
import {
  useAdminEscrows,
  useAdminLocationVenteEscrows,
  useAdminPayouts,
  useAdminSaleEscrows,
  useCinetPayBalance,
  useLedgerIntegrity,
  type AdminPayoutRow,
} from '@/lib/queries';
import {
  ESCROW_STATE_LABEL,
  ESCROW_STATE_TONE,
  LOCATION_VENTE_ESCROW_STATE_LABEL,
  LOCATION_VENTE_ESCROW_STATE_TONE,
  PAYMENT_PURPOSE_LABEL,
  PAYMENT_STATUS_LABEL,
  SALE_ESCROW_STATE_LABEL,
  SALE_ESCROW_STATE_TONE,
  formatDate,
  formatXOF,
} from '@/lib/labels';
import { ApiError, useSession } from '@/lib/session';

function ArbitrageForm({ escrowId, onDone }: { escrowId: string; onDone: () => void }) {
  const { authFetch } = useSession();
  const [issue, setIssue] = useState('REMBOURSER_LOCATAIRE');
  const [partBailleur, setPartBailleur] = useState('0.5');
  const [motivation, setMotivation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const payload = {
      escrowId,
      issue,
      motivation,
      ...(issue === 'PARTAGE' ? { partBailleur: Number(partBailleur) } : {}),
    };
    const parsed = arbitrageSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setBusy(true);
    try {
      await authFetch('/admin/escrow/arbitrer', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Arbitrage impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-ink/[0.06] pt-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Décision">
        <Select value={issue} onChange={(e) => setIssue(e.target.value)}>
          <option value="REMBOURSER_LOCATAIRE">Rembourser le locataire</option>
          <option value="LIBERER_BAILLEUR">Libérer au bailleur</option>
          <option value="PARTAGE">Partage</option>
        </Select>
      </Field>
      {issue === 'PARTAGE' && (
        <Field label="Part du bailleur (0 à 1)">
          <Input
            type="number"
            step="0.05"
            min="0"
            max="1"
            value={partBailleur}
            onChange={(e) => setPartBailleur(e.target.value)}
          />
        </Field>
      )}
      <Field label="Motivation">
        <Input value={motivation} onChange={(e) => setMotivation(e.target.value)} />
      </Field>
      <Button type="submit" variant="danger" loading={busy}>
        Trancher le litige
      </Button>
    </form>
  );
}

function ActeNotarieForm({ saleEscrowId, onDone }: { saleEscrowId: string; onDone: () => void }) {
  const { authFetch } = useSession();
  const [notaireNom, setNotaireNom] = useState('');
  const [notaireContact, setNotaireContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (notaireNom.trim().length < 2) {
      setError('Nom du notaire requis.');
      return;
    }
    setBusy(true);
    try {
      await authFetch('/admin/escrow/ventes/acte-notarie', {
        method: 'POST',
        body: JSON.stringify({
          saleEscrowId,
          notaireNom,
          notaireContact: notaireContact || undefined,
        }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-ink/[0.06] pt-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Notaire (nom)">
        <Input value={notaireNom} onChange={(e) => setNotaireNom(e.target.value)} />
      </Field>
      <Field label="Contact du notaire (facultatif)">
        <Input value={notaireContact} onChange={(e) => setNotaireContact(e.target.value)} />
      </Field>
      <Button type="submit" variant="brand" loading={busy}>
        Constater l’acte → libérer au vendeur
      </Button>
    </form>
  );
}

function ArbitrageLocationVenteForm({
  locationVenteEscrowId,
  onDone,
}: {
  locationVenteEscrowId: string;
  onDone: () => void;
}) {
  const { authFetch } = useSession();
  const [issue, setIssue] = useState('REMBOURSER_LOCATAIRE');
  const [motivation, setMotivation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const parsed = arbitrageLocationVenteSchema.safeParse({ locationVenteEscrowId, issue, motivation });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Formulaire invalide');
      return;
    }
    setBusy(true);
    try {
      await authFetch('/admin/escrow/location-vente/arbitrer', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Arbitrage impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-ink/[0.06] pt-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Décision">
        <Select value={issue} onChange={(e) => setIssue(e.target.value)}>
          <option value="REMBOURSER_LOCATAIRE">Rembourser l’acheteur-locataire</option>
          <option value="LIBERER_PROPRIETAIRE">En faveur du bailleur — le bail reprend</option>
        </Select>
      </Field>
      <Field label="Motivation">
        <Input value={motivation} onChange={(e) => setMotivation(e.target.value)} />
      </Field>
      <Button type="submit" variant="danger" loading={busy}>
        Trancher le litige
      </Button>
    </form>
  );
}

function ActeNotarieLocationVenteForm({
  locationVenteEscrowId,
  onDone,
}: {
  locationVenteEscrowId: string;
  onDone: () => void;
}) {
  const { authFetch } = useSession();
  const [notaireNom, setNotaireNom] = useState('');
  const [notaireContact, setNotaireContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (notaireNom.trim().length < 2) {
      setError('Nom du notaire requis.');
      return;
    }
    setBusy(true);
    try {
      await authFetch('/admin/escrow/location-vente/acte-notarie', {
        method: 'POST',
        body: JSON.stringify({
          locationVenteEscrowId,
          notaireNom,
          notaireContact: notaireContact || undefined,
        }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-ink/[0.06] pt-3">
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Notaire (nom)">
        <Input value={notaireNom} onChange={(e) => setNotaireNom(e.target.value)} />
      </Field>
      <Field label="Contact du notaire (facultatif)">
        <Input value={notaireContact} onChange={(e) => setNotaireContact(e.target.value)} />
      </Field>
      <Button type="submit" variant="brand" loading={busy}>
        Constater l’acte → libérer le crédit-achat au vendeur
      </Button>
    </form>
  );
}

const MOBILE_MONEY_OPERATORS = ['ORANGE', 'MTN', 'MOOV', 'WAVE'] as const;
const MOBILE_MONEY_OPERATOR_LABEL: Record<string, string> = {
  ORANGE: 'Orange Money',
  MTN: 'MTN MoMo',
  MOOV: 'Moov Money',
  WAVE: 'Wave',
};

function RelancerVersementForm({ row, onDone }: { row: AdminPayoutRow; onDone: () => void }) {
  const { authFetch } = useSession();
  const sansCoordonnees = !row.payerPhone || !row.operator;
  const [operator, setOperator] = useState(row.operator ?? '');
  const [payerPhone, setPayerPhone] = useState(row.payerPhone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body: { operator?: string; payerPhone?: string } = {};
      if (payerPhone.trim() && payerPhone.trim() !== (row.payerPhone ?? '')) {
        body.payerPhone = payerPhone.trim();
      }
      if (operator && operator !== (row.operator ?? '')) {
        body.operator = operator;
      }
      await authFetch(`/admin/escrow/versements/${row.id}/relancer`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Relance impossible');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-ink/[0.06] pt-3">
      {error && <Alert tone="error">{error}</Alert>}
      {sansCoordonnees && (
        <p className="text-xs text-faint">
          Ce versement n’a pas de coordonnées Mobile Money. Saisissez l’opérateur et le numéro du
          bénéficiaire pour le débloquer.
        </p>
      )}
      <Field label="Opérateur Mobile Money du bénéficiaire">
        <Select value={operator} onChange={(e) => setOperator(e.target.value)}>
          <option value="">— choisir —</option>
          {MOBILE_MONEY_OPERATORS.map((op) => (
            <option key={op} value={op}>
              {MOBILE_MONEY_OPERATOR_LABEL[op]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Numéro Mobile Money du bénéficiaire"
        hint="Corrigez-le si l’échec vient d’un mauvais numéro."
      >
        <Input
          value={payerPhone}
          onChange={(e) => setPayerPhone(e.target.value)}
          placeholder="+2250700000000"
        />
      </Field>
      <Button type="submit" variant="brand" loading={busy}>
        Relancer le versement
      </Button>
    </form>
  );
}

function PayoutsSection() {
  const queryClient = useQueryClient();
  const payouts = useAdminPayouts(true);
  const balance = useCinetPayBalance(true);
  const [open, setOpen] = useState<string | null>(null);

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'escrow'] });
  };

  const rows = payouts.data ?? [];
  const enEchec = rows.filter((r) => r.status === 'ECHOUE').length;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
          Versements sortants
        </h2>
        {balance.data?.configure && (
          <span className="tabular text-xs text-faint">
            Solde CinetPay : {formatXOF(balance.data.available)}
          </span>
        )}
      </div>
      <p className="text-xs text-faint">
        Libérations et remboursements en attente d’exécution ou en échec. Un versement en échec
        (float insuffisant, numéro invalide) est gelé ici jusqu’à régularisation — les fonds restent
        dus et le grand livre est inchangé.
        {enEchec > 0 && (
          <>
            {' '}
            <span className="font-medium text-critical">{enEchec} à régulariser.</span>
          </>
        )}
      </p>
      {rows.length === 0 && <p className="text-sm text-faint">Aucun versement en attente.</p>}
      {rows.map((r) => (
        <Card key={r.id}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="tabular font-medium text-ink">
                {formatXOF(r.amount)} · {PAYMENT_PURPOSE_LABEL[r.purpose] ?? r.purpose}
              </p>
              <p className="text-xs text-faint">
                {r.operator ?? '—'} · {r.payerPhone ?? 'sans numéro'} · initié le{' '}
                {formatDate(r.initiatedAt)}
                {r.tentatives > 0 && ` · ${r.tentatives} tentative(s)`}
              </p>
              {r.failureReason && (
                <p className="mt-1 text-xs text-critical">{r.failureReason}</p>
              )}
            </div>
            <Badge tone={r.status === 'ECHOUE' ? 'danger' : 'warning'}>
              {PAYMENT_STATUS_LABEL[r.status] ?? r.status}
            </Badge>
          </div>
          {r.status === 'ECHOUE' && (
            <>
              <button
                type="button"
                onClick={() => setOpen((o) => (o === r.id ? null : r.id))}
                className="mt-2 text-sm font-medium text-brand hover:underline"
              >
                {open === r.id ? 'Fermer' : 'Régulariser'}
              </button>
              {open === r.id && (
                <RelancerVersementForm
                  row={r}
                  onDone={() => {
                    setOpen(null);
                    invalidate();
                  }}
                />
              )}
            </>
          )}
        </Card>
      ))}
    </section>
  );
}

function AdminSequestresContent() {
  const queryClient = useQueryClient();
  const escrows = useAdminEscrows(true);
  const ventes = useAdminSaleEscrows(true);
  const locationsVente = useAdminLocationVenteEscrows(true);
  const integrite = useLedgerIntegrity(true);
  const [openArbitrage, setOpenArbitrage] = useState<string | null>(null);
  const [openActe, setOpenActe] = useState<string | null>(null);
  const [openArbitrageLv, setOpenArbitrageLv] = useState<string | null>(null);
  const [openActeLv, setOpenActeLv] = useState<string | null>(null);

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'escrow'] });
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Séquestres & litiges" />

      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>Intégrité du grand livre</CardTitle>
          {integrite.data && (
            <Badge tone={integrite.data.equilibre ? 'success' : 'danger'}>
              {integrite.data.equilibre
                ? 'Équilibré'
                : `${integrite.data.anomalies.length} anomalie(s)`}
            </Badge>
          )}
        </div>
        <p className="mt-1 text-xs text-faint">
          Pour chaque transaction, la somme des débits doit égaler la somme des crédits (tolérance
          nulle). Toute anomalie est un incident à geler.
        </p>
        {integrite.data && !integrite.data.equilibre && (
          <ul className="mt-2 text-xs text-critical">
            {integrite.data.anomalies.map((a, i) => (
              <li key={i}>
                {a.escrowId ?? a.saleEscrowId ?? a.locationVenteEscrowId} : écart {a.ecart}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section className="space-y-3">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Location</h2>
        {escrows.data?.length === 0 && <p className="text-sm text-faint">Aucun séquestre.</p>}
        {escrows.data?.map((e) => (
          <Card key={e.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="tabular font-medium text-ink">
                  {formatXOF(e.loyerMensuel)}/mois · dépôt {formatXOF(e.totalADeposer)}
                </p>
                <p className="text-xs text-faint">
                  Ouvert le {formatDate(e.createdAt)} · {e.id.slice(0, 8)}
                </p>
              </div>
              <Badge tone={ESCROW_STATE_TONE[e.state]}>{ESCROW_STATE_LABEL[e.state]}</Badge>
            </div>
            {e.state === 'LITIGE' && (
              <div className="mt-3 space-y-3">
                <MediationPanel escrowId={e.id} admin />
                <button
                  type="button"
                  onClick={() => setOpenArbitrage((o) => (o === e.id ? null : e.id))}
                  className="text-sm font-medium text-critical hover:underline"
                >
                  {openArbitrage === e.id ? 'Fermer' : 'Trancher ce litige'}
                </button>
                {openArbitrage === e.id && (
                  <ArbitrageForm
                    escrowId={e.id}
                    onDone={() => {
                      setOpenArbitrage(null);
                      invalidate();
                    }}
                  />
                )}
              </div>
            )}
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Vente</h2>
        {ventes.data?.length === 0 && (
          <p className="text-sm text-faint">Aucun séquestre de vente.</p>
        )}
        {ventes.data?.map((e) => (
          <Card key={e.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="tabular font-medium text-ink">
                  {formatXOF(e.prixVente)} · arrhes {formatXOF(e.arrhes)}
                </p>
                <p className="text-xs text-faint">
                  Ouvert le {formatDate(e.createdAt)} · {e.id.slice(0, 8)}
                </p>
              </div>
              <Badge tone={SALE_ESCROW_STATE_TONE[e.state]}>
                {SALE_ESCROW_STATE_LABEL[e.state]}
              </Badge>
            </div>
            {e.state === 'COMPROMIS_SIGNE' && (
              <>
                <button
                  type="button"
                  onClick={() => setOpenActe((o) => (o === e.id ? null : e.id))}
                  className="mt-2 text-sm font-medium text-brand hover:underline"
                >
                  {openActe === e.id ? 'Fermer' : 'Constater l’acte notarié'}
                </button>
                {openActe === e.id && (
                  <ActeNotarieForm
                    saleEscrowId={e.id}
                    onDone={() => {
                      setOpenActe(null);
                      invalidate();
                    }}
                  />
                )}
              </>
            )}
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
          Location-vente
        </h2>
        {locationsVente.data?.length === 0 && (
          <p className="text-sm text-faint">Aucun séquestre de location-vente.</p>
        )}
        {locationsVente.data?.map((e) => (
          <Card key={e.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="tabular font-medium text-ink">
                  {formatXOF(e.loyerMensuel)}/mois · crédit-achat {formatXOF(e.montantCreditAchatAccumule)}
                </p>
                <p className="text-xs text-faint">
                  Ouvert le {formatDate(e.createdAt)} · {e.id.slice(0, 8)}
                </p>
              </div>
              <Badge tone={LOCATION_VENTE_ESCROW_STATE_TONE[e.state]}>
                {LOCATION_VENTE_ESCROW_STATE_LABEL[e.state]}
              </Badge>
            </div>
            {e.state === 'LITIGE' && (
              <div className="mt-3 space-y-3">
                <MediationPanel escrowId={e.id} admin />
                <button
                  type="button"
                  onClick={() => setOpenArbitrageLv((o) => (o === e.id ? null : e.id))}
                  className="text-sm font-medium text-critical hover:underline"
                >
                  {openArbitrageLv === e.id ? 'Fermer' : 'Trancher ce litige'}
                </button>
                {openArbitrageLv === e.id && (
                  <ArbitrageLocationVenteForm
                    locationVenteEscrowId={e.id}
                    onDone={() => {
                      setOpenArbitrageLv(null);
                      invalidate();
                    }}
                  />
                )}
              </div>
            )}
            {e.state === 'OPTION_LEVEE' && (
              <>
                <button
                  type="button"
                  onClick={() => setOpenActeLv((o) => (o === e.id ? null : e.id))}
                  className="mt-2 text-sm font-medium text-brand hover:underline"
                >
                  {openActeLv === e.id ? 'Fermer' : 'Constater l’acte notarié'}
                </button>
                {openActeLv === e.id && (
                  <ActeNotarieLocationVenteForm
                    locationVenteEscrowId={e.id}
                    onDone={() => {
                      setOpenActeLv(null);
                      invalidate();
                    }}
                  />
                )}
              </>
            )}
          </Card>
        ))}
      </section>

      <PayoutsSection />
    </div>
  );
}

export default function AdminSequestresPage() {
  return (
    <RequireAuth roles={['ADMIN']}>
      <AdminSequestresContent />
    </RequireAuth>
  );
}
