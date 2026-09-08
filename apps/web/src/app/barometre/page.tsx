'use client';

import { useState } from 'react';
import { Commune, TransactionType } from '@monbail/domain';
import { Alert, Card, CardTitle, Container, Field, PageHeader, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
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
  const uniteMontant = transactionType === 'VENTE' ? 'Prix médian' : 'Loyer mensuel médian';

  return (
    <main className="py-10 sm:py-14">
      <Container>
        <PageHeader
          eyebrow="Baromètre du marché"
          title="Baromètre du marché"
          description={
            <>
              Loyers et prix de vente observés sur les annonces publiées, agrégés par commune et par
              type de bien. Un indicateur n’apparaît qu’au-delà de {data?.seuilEchantillon ?? 5}{' '}
              annonces comparables.
            </>
          }
        />
        {data?.calculeLe && (
          <p className="mt-2 text-xs text-faint">
            Dernier calcul : {new Date(data.calculeLe).toLocaleString('fr-FR')}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-end gap-4">
          <div className="inline-flex rounded-full bg-sunken p-1 text-sm">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTransactionType(t.value)}
                className={cn(
                  'rounded-full px-4 py-1.5 font-medium transition-[background-color,color,box-shadow] duration-fast ease-out',
                  transactionType === t.value ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
                )}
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

        <div className="mt-6 space-y-5">
          {isLoading && <p className="text-sm text-faint">Chargement…</p>}
          {error && <Alert tone="error">Impossible de charger le baromètre.</Alert>}

          {data && data.lignes.length === 0 && (
            <Alert tone="info">
              Pas encore assez d’annonces publiées pour cette sélection. Le baromètre se remplit à
              mesure que les annonces sont validées.
            </Alert>
          )}

          {data && data.communes.length > 0 && (
            <Card>
              <CardTitle>Synthèse par commune</CardTitle>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink/[0.07] text-left text-[11px] uppercase tracking-[0.12em] text-faint">
                      <th className="py-2 pr-3 font-medium">Commune</th>
                      <th className="py-2 pr-3 text-right font-medium">{uniteM2}</th>
                      <th className="py-2 pr-3 text-right font-medium">{uniteMontant}</th>
                      <th className="py-2 text-right font-medium">Annonces</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.communes.map((c) => (
                      <tr key={c.commune} className="border-b border-ink/[0.05] last:border-0">
                        <td className="py-2.5 pr-3 font-medium text-ink">{COMMUNE_LABEL[c.commune]}</td>
                        <td className="tabular py-2.5 pr-3 text-right text-muted">
                          {formatXOF(Math.round(c.prixM2Median))}
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right font-medium text-ink">
                          {formatXOF(c.montantMedian)}
                        </td>
                        <td className="tabular py-2.5 text-right text-faint">{c.echantillon}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {data && data.lignes.length > 0 && (
            <Card>
              <CardTitle>Détail par type de bien</CardTitle>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink/[0.07] text-left text-[11px] uppercase tracking-[0.12em] text-faint">
                      <th className="py-2 pr-3 font-medium">Commune</th>
                      <th className="py-2 pr-3 font-medium">Type</th>
                      <th className="py-2 pr-3 text-right font-medium">{uniteM2}</th>
                      <th className="py-2 pr-3 text-right font-medium">{uniteMontant}</th>
                      <th className="py-2 pr-3 text-right font-medium">Fourchette</th>
                      <th className="py-2 text-right font-medium">Annonces</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lignes.map((l) => (
                      <tr
                        key={`${l.commune}-${l.propertyType}`}
                        className="border-b border-ink/[0.05] last:border-0"
                      >
                        <td className="py-2.5 pr-3 text-ink">{COMMUNE_LABEL[l.commune]}</td>
                        <td className="py-2.5 pr-3 text-muted">{PROPERTY_TYPE_LABEL[l.propertyType]}</td>
                        <td className="tabular py-2.5 pr-3 text-right text-muted">
                          {formatXOF(Math.round(l.prixM2Median))}
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right font-medium text-ink">
                          {formatXOF(l.montantMedian)}
                        </td>
                        <td className="tabular py-2.5 pr-3 text-right text-faint">
                          {formatXOF(l.montantMin)} – {formatXOF(l.montantMax)}
                        </td>
                        <td className="tabular py-2.5 text-right text-faint">{l.echantillon}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      </Container>
    </main>
  );
}
