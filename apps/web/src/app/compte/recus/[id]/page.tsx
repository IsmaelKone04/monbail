'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Button, Card } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useReceipt } from '@/lib/queries';
import { formatXOF } from '@/lib/labels';

function Content({ id }: { id: string }) {
  const { data, isLoading, error } = useReceipt(id);

  if (error) {
    return (
      <main className="mx-auto max-w-lg px-5 py-8">
        <Alert tone="error">Reçu introuvable.</Alert>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 px-5 py-8">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/compte/recus" className="text-sm text-brand hover:underline">
          ← Mes reçus
        </Link>
        <Button variant="secondary" onClick={() => window.print()}>
          Imprimer
        </Button>
      </div>

      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <Card className="space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-lg font-bold text-brand">monbail</p>
              <p className="text-xs text-slate-500">Plateforme immobilière — Côte d’Ivoire</p>
            </div>
            <div className="text-right">
              <p className="font-semibold">Reçu {data.numero}</p>
              <p className="text-xs text-slate-500">
                {new Date(data.emisLe).toLocaleString('fr-FR')}
              </p>
            </div>
          </div>

          <div className="text-sm">
            <p className="text-slate-500">Bénéficiaire</p>
            <p className="font-medium">{data.beneficiaire}</p>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-1.5">Désignation</th>
                <th className="py-1.5 text-right">Montant HT</th>
              </tr>
            </thead>
            <tbody>
              {data.lignes.map((l, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1.5">{l.libelle}</td>
                  <td className="py-1.5 text-right">{formatXOF(l.montantHT)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Total HT</span>
              <span>{formatXOF(data.montantHT)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">
                TVA {data.tvaRate > 0 ? `(${(data.tvaRate * 100).toFixed(0)} %)` : '(non applicable)'}
              </span>
              <span>{formatXOF(data.montantTVA)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-bold">
              <span>Total TTC</span>
              <span>{formatXOF(data.montantTTC)}</span>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Document généré automatiquement. {data.typeLibelle}.
          </p>
        </Card>
      )}
    </main>
  );
}

export default function ReceiptPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireAuth>
      <Content id={params.id} />
    </RequireAuth>
  );
}
