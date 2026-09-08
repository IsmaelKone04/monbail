'use client';

import Link from 'next/link';
import type { BoostOffer } from '@monbail/domain';
import { Alert, Card, CardTitle, Container, PageHeader } from '@/components/ui';
import { useTarifs } from '@/lib/queries';
import { formatXOF } from '@/lib/labels';

export default function TarifsPage() {
  const { data, isLoading, error } = useTarifs();

  return (
    <main className="py-10 sm:py-14">
      <Container size="narrow" className="space-y-6">
        <PageHeader
          eyebrow="Tarifs"
          title="Tarifs"
          description={
            <>
              Publier une annonce et chercher un logement sont <strong>gratuits</strong>. monbail se
              rémunère sur le séquestre et sur des options facultatives.
            </>
          }
        />

        {error && <Alert tone="error">Tarifs indisponibles pour le moment.</Alert>}
        {isLoading && <p className="text-sm text-faint">Chargement…</p>}

        {data && (
          <>
            <Card>
              <CardTitle>Séquestre — commission</CardTitle>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Prélevée uniquement quand une transaction se conclut. Elle finance la protection de
                votre argent et le fonds de garantie.
              </p>
              <table className="mt-4 w-full text-sm">
                <tbody>
                  {[
                    ['Location — commission', `${(data.escrowCommissionRate * 100).toFixed(1)} %`],
                    ['Location — frais de service', formatXOF(data.escrowServiceFee)],
                    ['Vente — commission sur les arrhes', `${(data.saleCommissionRate * 100).toFixed(1)} %`],
                    ['Vente — frais de service', formatXOF(data.saleServiceFee)],
                  ].map(([label, value]) => (
                    <tr key={label} className="border-b border-ink/[0.05] last:border-0">
                      <td className="py-2.5 text-muted">{label}</td>
                      <td className="tabular py-2.5 text-right font-semibold text-ink">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <Card>
              <CardTitle>Mettre une annonce en avant</CardTitle>
              <p className="mt-1.5 text-sm text-muted">Facultatif. Paiement Mobile Money, à l’avance.</p>
              <table className="mt-4 w-full text-sm">
                <tbody>
                  {(Object.entries(data.boost) as [BoostOffer, { libelle: string; montant: number }][]).map(
                    ([o, b]) => (
                      <tr key={o} className="border-b border-ink/[0.05] last:border-0">
                        <td className="py-2.5 text-muted">{b.libelle}</td>
                        <td className="tabular py-2.5 text-right font-semibold text-ink">
                          {formatXOF(b.montant)}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </Card>

            <Card>
              <CardTitle>Pack vente sécurisée</CardTitle>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Pour vendre plus vite et rassurer :{' '}
                <strong className="font-semibold text-ink">{formatXOF(data.salePackPrice)}</strong> —
                vérification du titre foncier par nos équipes, créneau photos professionnelles, mise
                en avant 14 jours.
              </p>
            </Card>

            <p className="text-xs text-faint">
              Montants en FCFA.{' '}
              {data.tvaRate > 0
                ? `TVA ${(data.tvaRate * 100).toFixed(0)} % incluse.`
                : 'TVA non applicable.'}{' '}
              Voir aussi la{' '}
              <Link href="/transparence" className="font-medium text-brand hover:underline">
                page transparence
              </Link>
              .
            </p>
          </>
        )}
      </Container>
    </main>
  );
}
