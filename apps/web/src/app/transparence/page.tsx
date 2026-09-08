'use client';

import { Alert, Container, PageHeader, Stat } from '@/components/ui';
import { useTransparence } from '@/lib/queries';
import { formatXOF } from '@/lib/labels';

export default function TransparencePage() {
  const { data, isLoading, error } = useTransparence();

  return (
    <main className="py-10 sm:py-14">
      <Container size="narrow" className="space-y-6">
        <PageHeader
          eyebrow="Transparence"
          title="Transparence"
          description="Les chiffres de la plateforme, agrégés et arrondis. Aucune donnée individuelle n’est exposée. Mis à jour en continu."
        />

        {error && <Alert tone="error">Statistiques indisponibles pour le moment.</Alert>}
        {isLoading && <p className="text-sm text-faint">Chargement…</p>}

        {data && (
          <>
            <div className="grid gap-px overflow-hidden rounded-lg bg-ink/[0.06] ring-1 ring-inset ring-ink/[0.06] sm:grid-cols-2">
              {[
                { label: 'Annonces publiées', value: String(data.annoncesPubliees) },
                {
                  label: 'Annonces vérifiées',
                  value: String(data.annoncesVerifiees),
                  hint: 'documents ou visite sur place',
                },
                { label: 'Comptes à l’identité vérifiée', value: String(data.comptesVerifies) },
                {
                  label: 'Transactions sécurisées par séquestre',
                  value: String(data.transactionsSecurisees),
                },
                {
                  label: 'Montant passé en séquestre (cumulé)',
                  value: formatXOF(data.montantSequestreCumule),
                  hint: 'arrondi',
                },
                { label: 'Fonds de garantie', value: formatXOF(data.fondsGarantieSolde) },
                { label: 'Litiges résolus', value: String(data.litigesResolus) },
                {
                  label: 'Délai médian de résolution',
                  value:
                    data.delaiMedianResolutionJours == null
                      ? '—'
                      : `${data.delaiMedianResolutionJours} j`,
                },
                { label: 'Tentatives de fraude bloquées', value: String(data.arnaquesBloquees) },
                { label: 'Litiges en cours', value: String(data.litigesOuverts) },
              ].map((s) => (
                <div key={s.label} className="bg-surface p-5">
                  <Stat label={s.label} value={s.value} hint={s.hint} />
                </div>
              ))}
            </div>
            <p className="text-xs text-faint">
              Généré le {new Date(data.genereLe).toLocaleString('fr-FR')}.
            </p>
          </>
        )}
      </Container>
    </main>
  );
}
