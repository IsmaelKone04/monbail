'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { arbitrageSchema } from '@monbail/domain';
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
import { useAdminEscrows, useAdminSaleEscrows, useLedgerIntegrity } from '@/lib/queries';
import {
  ESCROW_STATE_LABEL,
  ESCROW_STATE_TONE,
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

function AdminSequestresContent() {
  const queryClient = useQueryClient();
  const escrows = useAdminEscrows(true);
  const ventes = useAdminSaleEscrows(true);
  const integrite = useLedgerIntegrity(true);
  const [openArbitrage, setOpenArbitrage] = useState<string | null>(null);
  const [openActe, setOpenActe] = useState<string | null>(null);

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
                {a.escrowId ?? a.saleEscrowId} : écart {a.ecart}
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
