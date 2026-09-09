'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Button, Card, Spinner, Table, TBody, THead, TD, TH, TR } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useReceipt } from '@/lib/queries';
import { formatXOF } from '@/lib/labels';

function Content({ id }: { id: string }) {
  const { data, isLoading, error } = useReceipt(id);

  if (error) {
    return (
      <div className="max-w-lg">
        <Alert tone="error">Reçu introuvable.</Alert>
      </div>
    );
  }

  return (
    <div className="max-w-lg space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/compte/recus" className="text-sm text-brand hover:underline">
          ← Mes reçus
        </Link>
        <Button variant="secondary" size="sm" onClick={() => window.print()}>
          Imprimer
        </Button>
      </div>

      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}

      {data && (
        <Card className="space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-lg font-semibold tracking-tight text-ink">monbail</p>
              <p className="text-xs text-faint">Plateforme immobilière — Côte d’Ivoire</p>
            </div>
            <div className="text-right">
              <p className="font-semibold text-ink">Reçu {data.numero}</p>
              <p className="text-xs text-faint">{new Date(data.emisLe).toLocaleString('fr-FR')}</p>
            </div>
          </div>

          <div className="text-sm">
            <p className="text-muted">Bénéficiaire</p>
            <p className="font-medium text-ink">{data.beneficiaire}</p>
          </div>

          <Table>
            <THead>
              <TR>
                <TH>Désignation</TH>
                <TH numeric>Montant HT</TH>
              </TR>
            </THead>
            <TBody>
              {data.lignes.map((l, i) => (
                <TR key={i}>
                  <TD>{l.libelle}</TD>
                  <TD numeric>{formatXOF(l.montantHT)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>

          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Total HT</span>
              <span className="tabular">{formatXOF(data.montantHT)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">
                TVA {data.tvaRate > 0 ? `(${(data.tvaRate * 100).toFixed(0)} %)` : '(non applicable)'}
              </span>
              <span className="tabular">{formatXOF(data.montantTVA)}</span>
            </div>
            <div className="flex justify-between border-t border-ink/[0.07] pt-1 font-semibold text-ink">
              <span>Total TTC</span>
              <span className="tabular">{formatXOF(data.montantTTC)}</span>
            </div>
          </div>

          <p className="text-[11px] text-faint">
            Document généré automatiquement. {data.typeLibelle}.
          </p>
        </Card>
      )}
    </div>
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
