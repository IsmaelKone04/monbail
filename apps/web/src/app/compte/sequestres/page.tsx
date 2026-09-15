'use client';

import Link from 'next/link';
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyEscrows, useMyLocationVenteEscrows, useMySaleEscrows } from '@/lib/queries';
import {
  ESCROW_STATE_LABEL,
  ESCROW_STATE_TONE,
  LOCATION_VENTE_ESCROW_STATE_LABEL,
  LOCATION_VENTE_ESCROW_STATE_TONE,
  SALE_ESCROW_STATE_LABEL,
  SALE_ESCROW_STATE_TONE,
  formatDate,
  formatXOF,
} from '@/lib/labels';

function SequestresContent() {
  const locations = useMyEscrows();
  const ventes = useMySaleEscrows();
  const locationsVente = useMyLocationVenteEscrows();

  const chargement = locations.isLoading || ventes.isLoading || locationsVente.isLoading;
  const rienEnCours =
    !chargement &&
    (locations.data?.length ?? 0) === 0 &&
    (ventes.data?.length ?? 0) === 0 &&
    (locationsVente.data?.length ?? 0) === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Votre compte"
        title="Mes séquestres"
        description="Le séquestre protège votre argent : les fonds sont conservés par monbail et ne sont versés qu’une fois la contrepartie vérifiée."
      />

      {(locations.error || ventes.error || locationsVente.error) && (
        <Alert tone="error">Impossible de charger vos séquestres pour le moment.</Alert>
      )}

      {chargement && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}

      {rienEnCours && (
        <EmptyState
          title="Aucun séquestre en cours"
          action={
            <Link href="/annonces" className="text-sm font-medium text-brand hover:underline">
              Parcourir les annonces →
            </Link>
          }
        >
          Depuis une annonce, choisissez « Réserver via séquestre » (location), « Faire une offre
          sécurisée » (vente), ou « Ouvrir le séquestre » (location-vente).
        </EmptyState>
      )}

      {(locations.data?.length ?? 0) > 0 && (
        <section className="space-y-3">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Location</h2>
          {locations.data?.map((e) => (
            <Link key={e.id} href={`/compte/sequestres/${e.id}`} className="block">
              <Card interactive>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">
                      {e.role === 'LOCATAIRE' ? 'Je loue' : 'Je mets en location'} —{' '}
                      <span className="tabular">{formatXOF(e.loyerMensuel)}/mois</span>
                    </p>
                    <p className="text-xs text-faint">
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
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">Vente</h2>
          {ventes.data?.map((e) => (
            <Link key={e.id} href={`/compte/sequestres/vente/${e.id}`} className="block">
              <Card interactive>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">
                      {e.role === 'ACHETEUR' ? 'J’achète' : 'Je vends'} —{' '}
                      <span className="tabular">{formatXOF(e.prixVente)}</span>
                    </p>
                    <p className="text-xs text-faint">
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

      {(locationsVente.data?.length ?? 0) > 0 && (
        <section className="space-y-3">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
            Location-vente
          </h2>
          {locationsVente.data?.map((e) => (
            <Link key={e.id} href={`/compte/sequestres/location-vente/${e.id}`} className="block">
              <Card interactive>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">
                      {e.role === 'ACHETEUR_LOCATAIRE' ? 'Je loue avec option d’achat' : 'Je loue-vends'} —{' '}
                      <span className="tabular">{formatXOF(e.loyerMensuel)}/mois</span>
                    </p>
                    <p className="text-xs text-faint">
                      Ouvert le {formatDate(e.createdAt)} · crédit-achat {formatXOF(e.montantCreditAchatAccumule)}
                    </p>
                  </div>
                  <Badge tone={LOCATION_VENTE_ESCROW_STATE_TONE[e.state]}>
                    {LOCATION_VENTE_ESCROW_STATE_LABEL[e.state]}
                  </Badge>
                </div>
              </Card>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}

export default function SequestresPage() {
  return (
    <RequireAuth>
      <SequestresContent />
    </RequireAuth>
  );
}
