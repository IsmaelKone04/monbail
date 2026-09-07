'use client';

import Link from 'next/link';
import type { BoostOffer } from '@monbail/domain';
import { Alert, Card } from '@/components/ui';
import { useTarifs } from '@/lib/queries';
import { formatXOF } from '@/lib/labels';

export default function TarifsPage() {
  const { data, isLoading, error } = useTarifs();

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold">Tarifs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Publier une annonce et chercher un logement sont <strong>gratuits</strong>. monbail se
          rémunère sur le séquestre et sur des options facultatives.
        </p>
      </div>

      {error && <Alert tone="error">Tarifs indisponibles pour le moment.</Alert>}
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}

      {data && (
        <>
          <Card>
            <h2 className="text-sm font-semibold text-slate-700">Séquestre — commission</h2>
            <p className="mt-1 text-sm text-slate-600">
              Prélevée uniquement quand une transaction se conclut. Elle finance la protection de
              votre argent et le fonds de garantie.
            </p>
            <table className="mt-3 w-full text-sm">
              <tbody>
                <tr className="border-b border-slate-100">
                  <td className="py-1.5">Location — commission</td>
                  <td className="py-1.5 text-right font-semibold">
                    {(data.escrowCommissionRate * 100).toFixed(1)} %
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="py-1.5">Location — frais de service</td>
                  <td className="py-1.5 text-right font-semibold">{formatXOF(data.escrowServiceFee)}</td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="py-1.5">Vente — commission sur les arrhes</td>
                  <td className="py-1.5 text-right font-semibold">
                    {(data.saleCommissionRate * 100).toFixed(1)} %
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5">Vente — frais de service</td>
                  <td className="py-1.5 text-right font-semibold">{formatXOF(data.saleServiceFee)}</td>
                </tr>
              </tbody>
            </table>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-slate-700">Mettre une annonce en avant</h2>
            <p className="mt-1 text-sm text-slate-600">Facultatif. Paiement Mobile Money, à l’avance.</p>
            <table className="mt-3 w-full text-sm">
              <tbody>
                {(Object.entries(data.boost) as [BoostOffer, { libelle: string; montant: number }][]).map(
                  ([o, b]) => (
                    <tr key={o} className="border-b border-slate-100 last:border-0">
                      <td className="py-1.5">{b.libelle}</td>
                      <td className="py-1.5 text-right font-semibold">{formatXOF(b.montant)}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-slate-700">Pack vente sécurisée</h2>
            <p className="mt-1 text-sm text-slate-600">
              Pour vendre plus vite et rassurer : <strong>{formatXOF(data.salePackPrice)}</strong> —
              vérification du titre foncier par nos équipes, créneau photos professionnelles, mise en
              avant 14 jours.
            </p>
          </Card>

          <p className="text-xs text-slate-400">
            Montants en FCFA.{' '}
            {data.tvaRate > 0
              ? `TVA ${(data.tvaRate * 100).toFixed(0)} % incluse.`
              : 'TVA non applicable.'}{' '}
            Voir aussi la{' '}
            <Link href="/transparence" className="text-brand hover:underline">
              page transparence
            </Link>
            .
          </p>
        </>
      )}
    </main>
  );
}
