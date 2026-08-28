'use client';

import { Alert, Card } from '@/components/ui';
import { useTransparence } from '@/lib/queries';
import { formatXOF } from '@/lib/labels';

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <p className="text-2xl font-bold text-brand">{value}</p>
      <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </Card>
  );
}

export default function TransparencePage() {
  const { data, isLoading, error } = useTransparence();

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold">Transparence</h1>
        <p className="mt-1 text-sm text-slate-500">
          Les chiffres de la plateforme, agrégés et arrondis. Aucune donnée individuelle n’est
          exposée. Mis à jour en continu.
        </p>
      </div>

      {error && <Alert tone="error">Statistiques indisponibles pour le moment.</Alert>}
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Stat label="Annonces publiées" value={String(data.annoncesPubliees)} />
            <Stat
              label="Annonces vérifiées"
              value={String(data.annoncesVerifiees)}
              hint="documents ou visite sur place"
            />
            <Stat label="Comptes à l’identité vérifiée" value={String(data.comptesVerifies)} />
            <Stat
              label="Transactions sécurisées par séquestre"
              value={String(data.transactionsSecurisees)}
            />
            <Stat
              label="Montant passé en séquestre (cumulé)"
              value={formatXOF(data.montantSequestreCumule)}
              hint="arrondi"
            />
            <Stat label="Fonds de garantie" value={formatXOF(data.fondsGarantieSolde)} />
            <Stat label="Litiges résolus" value={String(data.litigesResolus)} />
            <Stat
              label="Délai médian de résolution"
              value={
                data.delaiMedianResolutionJours == null
                  ? '—'
                  : `${data.delaiMedianResolutionJours} j`
              }
            />
            <Stat label="Tentatives de fraude bloquées" value={String(data.arnaquesBloquees)} />
            <Stat label="Litiges en cours" value={String(data.litigesOuverts)} />
          </div>
          <p className="text-xs text-slate-400">
            Généré le {new Date(data.genereLe).toLocaleString('fr-FR')}.
          </p>
        </>
      )}
    </main>
  );
}
