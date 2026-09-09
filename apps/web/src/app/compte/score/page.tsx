'use client';

import Link from 'next/link';
import { Alert, Badge, Card, CardTitle, PageHeader, Spinner } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { useMyScore } from '@/lib/queries';
import { SCORE_BADGE_LABEL } from '@/lib/labels';

function Jauge({ score }: { score: number }) {
  const tone =
    score >= 65 ? 'bg-brand' : score >= 35 ? 'bg-premium' : 'bg-critical';
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-2">
        <span className="tabular text-4xl font-semibold tracking-tight text-ink-strong">{score}</span>
        <span className="text-sm text-faint">/ 100</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-sunken">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

function Content() {
  const { data, isLoading, error } = useMyScore();

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        eyebrow="Votre compte"
        title="Mon monbail Score"
        description="Une réputation portable, calculée de façon transparente. Elle informe les autres usagers ; elle ne bloque jamais l’accès à la plateforme."
      />

      {error && <Alert tone="error">Score indisponible.</Alert>}
      {isLoading && (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      )}

      {data && (
        <>
          <Card className="space-y-3">
            <Jauge score={data.score} />
            {data.badges.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {data.badges.map((b) => (
                  <Badge key={b} tone={b === 'A_SURVEILLER' ? 'danger' : 'success'}>
                    {SCORE_BADGE_LABEL[b] ?? b}
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-xs text-faint">
              Base neutre : {data.base}.{' '}
              {data.calculeLe &&
                `Dernier calcul : ${new Date(data.calculeLe).toLocaleString('fr-FR')}.`}
            </p>
          </Card>

          <Card>
            <CardTitle className="mb-3">Ce qui compose votre score</CardTitle>
            {data.lignes.length === 0 ? (
              <p className="text-sm text-muted">
                Rien encore. Vérifiez votre identité et menez une première transaction à terme.
              </p>
            ) : (
              <ul>
                {data.lignes.map((l) => (
                  <li
                    key={l.reason}
                    className="flex items-center justify-between border-b border-ink/[0.05] py-2 text-sm last:border-0"
                  >
                    <span className="text-ink">
                      {l.libelle}
                      {l.occurrences > 1 && <span className="text-faint"> ×{l.occurrences}</span>}
                    </span>
                    <span
                      className={
                        l.contribution >= 0
                          ? 'tabular font-semibold text-brand-dark'
                          : 'tabular font-semibold text-critical'
                      }
                    >
                      {l.contribution >= 0 ? '+' : ''}
                      {l.contribution}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-xs text-faint">
            Comment améliorer votre score ?{' '}
            <Link href="/aide/verifier-mon-identite-kyc" className="text-brand hover:underline">
              Vérifiez votre identité
            </Link>
            , répondez vite dans la messagerie, menez vos transactions à terme, évitez les litiges.
          </p>
        </>
      )}
    </div>
  );
}

export default function ScorePage() {
  return (
    <RequireAuth>
      <Content />
    </RequireAuth>
  );
}
