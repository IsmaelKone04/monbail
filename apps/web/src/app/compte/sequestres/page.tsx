'use client';

import Link from 'next/link';
import { Alert, Badge, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyEscrows, useMySaleEscrows } from '@/lib/queries';
import {
  ESCROW_STATE_LABEL,
  ESCROW_STATE_TONE,
  SALE_ESCROW_STATE_LABEL,
  SALE_ESCROW_STATE_TONE,
  formatDate,
  formatXOF,
} from '@/lib/labels';

function SequestresContent() {
  const locations = useMyEscrows();
  const ventes = useMySaleEscrows();

  const rienEnCours =
    !locations.isLoading &&
    !ventes.isLoading &&
    (locations.data?.length ?? 0) === 0 &&
    (ventes.data?.length ?? 0) === 0;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold">Mes séquestres</h1>
        <p className="mt-1 text-sm text-slate-500">
          Le séquestre protège votre argent : les fonds sont conservés par monbail et ne sont versés
          qu’une fois la contrepartie vérifiée.
        </p>
      </div>

      {(locations.error || ventes.error) && (
        <Alert tone="error">Impossible de charger vos séquestres pour le moment.</Alert>
      )}

      {rienEnCours && (
        <Card>
          <p className="text-sm text-slate-600">
            Vous n’avez aucun séquestre en cours. Depuis une annonce, choisissez «&nbsp;Réserver via
            séquestre&nbsp;» (location) ou «&nbsp;Faire une offre sécurisée&nbsp;» (vente).
          </p>
          <Link href="/annonces" className="mt-3 inline-block text-sm text-brand hover:underline">
            Parcourir les annonces →
          </Link>
        </Card>
      )}

      {(locations.data?.length ?? 0) > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Location</h2>
          {locations.data?.map((e) => (
            <Link key={e.id} href={`/compte/sequestres/${e.id}`}>
              <Card className="transition hover:border-brand">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {e.role === 'LOCATAIRE' ? 'Je loue' : 'Je mets en location'} —{' '}
                      {formatXOF(e.loyerMensuel)}/mois
                    </p>
                    <p className="text-xs text-slate-500">
                      Ouvert le {formatDate(e.createdAt)} · dépôt {formatXOF(e.totalADeposer)}
                    </p>
                  </div>
                  <Badge tone={ESCROW_STATE_TONE[e.state]}>{ESCROW_STATE_LABEL[e.state]}</Badge>
                </div>
              </Card>
            </Link>
          ))}
        </section>
      )}

      {(ventes.data?.length ?? 0) > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Vente</h2>
          {ventes.data?.map((e) => (
            <Link key={e.id} href={`/compte/sequestres/vente/${e.id}`}>
              <Card className="transition hover:border-brand">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {e.role === 'ACHETEUR' ? 'J’achète' : 'Je vends'} — {formatXOF(e.prixVente)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Ouvert le {formatDate(e.createdAt)} · arrhes {formatXOF(e.arrhes)}
                    </p>
                  </div>
                  <Badge tone={SALE_ESCROW_STATE_TONE[e.state]}>
                    {SALE_ESCROW_STATE_LABEL[e.state]}
                  </Badge>
                </div>
              </Card>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}

export default function SequestresPage() {
  return (
    <RequireAuth>
      <SequestresContent />
    </RequireAuth>
  );
}
