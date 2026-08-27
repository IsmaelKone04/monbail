'use client';

import { useState } from 'react';
import { Commune, TransactionType } from '@monbail/domain';
import { Alert, Card, Field, Select } from '@/components/ui';
import { useBarometre } from '@/lib/queries';
import { COMMUNE_LABEL, PROPERTY_TYPE_LABEL, formatXOF } from '@/lib/labels';

const TABS: Array<{ value: TransactionType; label: string }> = [
  { value: 'LOCATION', label: 'Location' },
  { value: 'VENTE', label: 'Vente' },
];

export default function BarometrePage() {
  const [transactionType, setTransactionType] = useState<TransactionType>('LOCATION');
  const [commune, setCommune] = useState<Commune | ''>('');
  const { data, isLoading, error } = useBarometre({
    transactionType,
    commune: commune || undefined,
  });

  const uniteM2 = transactionType === 'VENTE' ? 'Prix/m²' : 'Loyer/m²';
  const uniteMontant =
    transactionType === 'VENTE' ? 'Prix médian' : 'Loyer mensuel médian';

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold">Baromètre du marché</h1>
        <p className="mt-1 text-sm text-slate-600">
          Loyers et prix de vente observés sur les annonces publiées, agrégés par commune et par
          type de bien. Un indicateur n’apparaît qu’au-delà de {data?.seuilEchantillon ?? 5}{' '}
          annonces comparables.
        </p>
        {data?.calculeLe && (
          <p className="mt-1 text-xs text-slate-400">
            Dernier calcul : {new Date(data.calculeLe).toLocaleString('fr-FR')}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-sm">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTransactionType(t.value)}
              className={`rounded-md px-4 py-1.5 font-medium transition ${
                transactionType === t.value ? 'bg-brand text-white' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Field label="Commune">
          <Select value={commune} onChange={(e) => setCommune(e.target.value as Commune | '')}>
            <option value="">Toutes</option>
            {Object.values(Commune).map((c) => (
              <option key={c} value={c}>
                {COMMUNE_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isLoading && <p className="text-sm text-slate-500">Chargement…</p>}
      {error && <Alert tone="error">Impossible de charger le baromètre.</Alert>}

      {data && data.lignes.length === 0 && (
        <Alert tone="info">
          Pas encore assez d’annonces publiées pour cette sélection. Le baromètre se remplit à mesure
          que les annonces sont validées.
        </Alert>
      )}

      {data && data.communes.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Synthèse par commune</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-400">
                  <th className="py-1 pr-3">Commune</th>
                  <th className="py-1 pr-3 text-right">{uniteM2}</th>
                  <th className="py-1 pr-3 text-right">{uniteMontant}</th>
                  <th className="py-1 text-right">Annonces</th>
                </tr>
              </thead>
              <tbody>
                {data.communes.map((c) => (
                  <tr key={c.commune} className="border-t border-slate-100">
                    <td className="py-1.5 pr-3 font-medium">{COMMUNE_LABEL[c.commune]}</td>
                    <td className="py-1.5 pr-3 text-right">{formatXOF(Math.round(c.prixM2Median))}</td>
                    <td className="py-1.5 pr-3 text-right">{formatXOF(c.montantMedian)}</td>
                    <td className="py-1.5 text-right text-slate-500">{c.echantillon}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {data && data.lignes.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Détail par type de bien</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-400">
                  <th className="py-1 pr-3">Commune</th>
                  <th className="py-1 pr-3">Type</th>
                  <th className="py-1 pr-3 text-right">{uniteM2}</th>
                  <th className="py-1 pr-3 text-right">{uniteMontant}</th>
                  <th className="py-1 pr-3 text-right">Fourchette</th>
                  <th className="py-1 text-right">Annonces</th>
                </tr>
              </thead>
              <tbody>
                {data.lignes.map((l) => (
                  <tr
                    key={`${l.commune}-${l.propertyType}`}
                    className="border-t border-slate-100"
                  >
                    <td className="py-1.5 pr-3">{COMMUNE_LABEL[l.commune]}</td>
                    <td className="py-1.5 pr-3">{PROPERTY_TYPE_LABEL[l.propertyType]}</td>
                    <td className="py-1.5 pr-3 text-right">{formatXOF(Math.round(l.prixM2Median))}</td>
                    <td className="py-1.5 pr-3 text-right">{formatXOF(l.montantMedian)}</td>
                    <td className="py-1.5 pr-3 text-right text-slate-500">
                      {formatXOF(l.montantMin)} – {formatXOF(l.montantMax)}
                    </td>
                    <td className="py-1.5 text-right text-slate-500">{l.echantillon}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </main>
  );
}
